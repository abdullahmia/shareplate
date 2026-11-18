import { Injectable, NotFoundException } from '@nestjs/common';
import { type AuthenticatedUser, ERROR_CODES } from '@shareplate/common';
import type { DeactivateAccountInput, UpdateProfileInput } from '@shareplate/validations';
import { and, asc, eq, isNotNull, isNull, lte, sql } from 'drizzle-orm';
import { DatabaseService } from '../../database/database.service';
import { notificationPreferences, userPrivateDetails, users } from '../../database/schema';

@Injectable()
export class UsersService {
  constructor(private readonly databaseService: DatabaseService) {}

  async getMe(user: AuthenticatedUser) {
    const profile = await this.databaseService.db.query.users.findFirst({
      where: eq(users.id, user.id),
      with: {
        privateDetails: true,
        notificationPreferences: { orderBy: asc(notificationPreferences.eventType) },
      },
    });

    if (!profile) {
      throw new NotFoundException({
        errorCode: ERROR_CODES.NOT_FOUND,
        message: 'User profile not found',
      });
    }

    const details = profile.privateDetails;
    return {
      id: profile.id,
      name: profile.name,
      email: profile.email,
      phone: profile.phone,
      role: profile.role,
      donorType: profile.donorType,
      status: profile.status,
      language: profile.language,
      avatarUrl: profile.avatarUrl,
      termsAcceptedAt: profile.termsAcceptedAt,
      privacyAcceptedAt: profile.privacyAcceptedAt,
      privateDetails: {
        addressLine: details?.addressLine ?? null,
        areaId: details?.areaId ?? null,
        secondaryPhone: details?.secondaryPhone ?? null,
        lat: details?.location?.lat ?? null,
        lng: details?.location?.lng ?? null,
      },
      notificationPreferences: profile.notificationPreferences.map((pref) => ({
        eventType: pref.eventType,
        inApp: pref.inApp,
        email: pref.email,
        sms: pref.sms,
        webPush: pref.webPush,
      })),
    };
  }

  /** Fields left `undefined` in the input keep their stored values. */
  async updateMe(user: AuthenticatedUser, input: UpdateProfileInput) {
    await this.databaseService.db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          name: input.name,
          phone: input.phone,
          donorType: input.donorType,
          language: input.language,
          // `null` clears the avatar
          avatarUrl: input.avatarUrl,
        })
        .where(eq(users.id, user.id));

      const details = {
        addressLine: input.addressLine,
        // `null` clears the area
        areaId: input.areaId,
        secondaryPhone: input.secondaryPhone,
        location:
          input.lat !== undefined && input.lng !== undefined
            ? { lat: input.lat, lng: input.lng }
            : undefined,
      };
      if (Object.values(details).some((value) => value !== undefined)) {
        await tx
          .insert(userPrivateDetails)
          .values({ userId: user.id, ...details })
          .onConflictDoUpdate({
            target: userPrivateDetails.userId,
            set: details,
          });
      }

      if (input.notificationPreferences && input.notificationPreferences.length > 0) {
        // One row per event type; the last entry wins if an event type is repeated
        const preferences = [
          ...new Map(input.notificationPreferences.map((pref) => [pref.eventType, pref])).values(),
        ];
        await tx
          .insert(notificationPreferences)
          .values(
            preferences.map((pref) => ({
              userId: user.id,
              eventType: pref.eventType,
              inApp: pref.inApp,
              email: pref.email,
              sms: pref.sms,
              webPush: pref.webPush,
            })),
          )
          .onConflictDoUpdate({
            target: [notificationPreferences.userId, notificationPreferences.eventType],
            set: {
              inApp: sql`excluded.in_app`,
              email: sql`excluded.email`,
              sms: sql`excluded.sms`,
              webPush: sql`excluded.web_push`,
            },
          });
      }
    });

    if (input.name || input.language) {
      await this.databaseService.supabaseAdmin.auth.admin.updateUserById(user.id, {
        user_metadata: {
          name: input.name ?? user.name,
          role: user.role,
          status: user.status,
          language: input.language ?? user.language,
        },
      });
    }

    return this.getMe(user);
  }

  /**
   * Deactivates the user's account immediately, revokes active sessions, and optionally
   * schedules PII deletion (FR-07, NFR-14, Sec 6.2). Open listings and claims are cancelled
   * here once their tables exist (Specs 04 and 05).
   */
  async deactivateMe(user: AuthenticatedUser, input: DeactivateAccountInput) {
    const deactivatedAt = new Date();

    await this.databaseService.db
      .update(users)
      .set({
        status: 'deactivated',
        deletionRequestedAt: input.requestPersonalDataDeletion ? deactivatedAt : undefined,
        updatedAt: deactivatedAt,
      })
      .where(eq(users.id, user.id));

    await this.databaseService.supabaseAdmin.auth.admin.updateUserById(user.id, {
      user_metadata: {
        name: user.name,
        role: user.role,
        status: 'deactivated',
      },
    });
    await this.databaseService.supabaseAdmin.auth.admin.signOut(user.id);

    return {
      id: user.id,
      status: 'deactivated' as const,
      deletionRequestedAt: input.requestPersonalDataDeletion ? deactivatedAt.toISOString() : null,
      deactivatedAt: deactivatedAt.toISOString(),
    };
  }

  /**
   * Anonymizes personal fields (`name = 'Deleted User'`, `email = NULL`, `phone = NULL`)
   * and deletes `user_private_details` while keeping user row & handover history intact (NFR-14, Sec 6.2).
   */
  async anonymizeUserPii(userId: string): Promise<{ anonymized: boolean; userId: string }> {
    await this.databaseService.db.transaction(async (tx) => {
      await tx.delete(userPrivateDetails).where(eq(userPrivateDetails.userId, userId));
      await tx.delete(notificationPreferences).where(eq(notificationPreferences.userId, userId));
      await tx
        .update(users)
        .set({
          name: 'Deleted User',
          email: null,
          phone: null,
          avatarUrl: null,
          status: 'deactivated',
          anonymizedAt: sql`now()`,
        })
        .where(eq(users.id, userId));
    });

    return { anonymized: true, userId };
  }

  /**
   * Processes accounts whose confirmed deletion request is >= 30 days old (NFR-14).
   */
  async processDueAccountAnonymizations(): Promise<number> {
    // The first two conditions match the partial index idx_users_deletion_requested
    const due = await this.databaseService.db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          isNotNull(users.deletionRequestedAt),
          isNull(users.anonymizedAt),
          lte(users.deletionRequestedAt, sql`now() - interval '30 days'`),
        ),
      );

    for (const row of due) {
      await this.anonymizeUserPii(row.id);
    }

    return due.length;
  }
}
