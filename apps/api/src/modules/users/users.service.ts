import { Injectable, NotFoundException } from '@nestjs/common';
import {
  type AuthenticatedUser,
  ERROR_CODES,
  type UserRole,
  type UserStatus,
} from '@shareplate/common';
import type { DeactivateAccountInput, UpdateProfileInput } from '@shareplate/validations';
import { DatabaseService } from '../../database/database.service';

export interface FullUserProfileRow {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: string;
  donor_type: string | null;
  status: string;
  language: string;
  avatar_url: string | null;
  terms_accepted_at: string;
  privacy_accepted_at: string;
  address_line: string | null;
  area_id: string | null;
  secondary_phone: string | null;
  lat: number | null;
  lng: number | null;
}

export interface NotificationPreferenceRow {
  event_type: string;
  in_app: boolean;
  email: boolean;
  sms: boolean;
  web_push: boolean;
}

@Injectable()
export class UsersService {
  constructor(private readonly databaseService: DatabaseService) {}

  async getMe(user: AuthenticatedUser) {
    const profileRes = await this.databaseService.query<FullUserProfileRow>(
      `SELECT
         u.id,
         u.name,
         u.email,
         u.phone,
         u.role,
         u.donor_type,
         u.status,
         u.language,
         u.avatar_url,
         u.terms_accepted_at,
         u.privacy_accepted_at,
         upd.address_line,
         upd.area_id,
         upd.secondary_phone,
         ST_Y(upd.location::geometry) AS lat,
         ST_X(upd.location::geometry) AS lng
       FROM public.users u
       LEFT JOIN public.user_private_details upd ON upd.user_id = u.id
       WHERE u.id = $1
       LIMIT 1`,
      [user.id],
    );

    const row = profileRes.rows[0];
    if (!row) {
      throw new NotFoundException({
        errorCode: ERROR_CODES.NOT_FOUND,
        message: 'User profile not found',
      });
    }

    const prefsRes = await this.databaseService.query<NotificationPreferenceRow>(
      `SELECT event_type, in_app, email, sms, web_push
       FROM public.notification_preferences
       WHERE user_id = $1
       ORDER BY event_type ASC`,
      [user.id],
    );

    return {
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      role: row.role,
      donorType: row.donor_type,
      status: row.status,
      language: row.language,
      avatarUrl: row.avatar_url,
      termsAcceptedAt: row.terms_accepted_at,
      privacyAcceptedAt: row.privacy_accepted_at,
      privateDetails: {
        addressLine: row.address_line,
        areaId: row.area_id,
        secondaryPhone: row.secondary_phone,
        lat: row.lat,
        lng: row.lng,
      },
      notificationPreferences: prefsRes.rows.map((p) => ({
        eventType: p.event_type,
        inApp: p.in_app,
        email: p.email,
        sms: p.sms,
        webPush: p.web_push,
      })),
    };
  }

  async updateMe(user: AuthenticatedUser, input: UpdateProfileInput) {
    await this.databaseService.withTransaction(async (client) => {
      await client.query(
        `UPDATE public.users
         SET name = COALESCE($2, name),
             phone = COALESCE($3, phone),
             donor_type = COALESCE($4, donor_type),
             language = COALESCE($5, language),
             avatar_url = CASE WHEN $6::boolean THEN $7 ELSE avatar_url END,
             updated_at = NOW()
         WHERE id = $1`,
        [
          user.id,
          input.name ?? null,
          input.phone ?? null,
          input.donorType ?? null,
          input.language ?? null,
          input.avatarUrl !== undefined,
          input.avatarUrl ?? null,
        ],
      );

      if (
        input.addressLine !== undefined ||
        input.areaId !== undefined ||
        input.secondaryPhone !== undefined ||
        (input.lat !== undefined && input.lng !== undefined)
      ) {
        const hasCoords = input.lat !== undefined && input.lng !== undefined;
        await client.query(
          `INSERT INTO public.user_private_details (
             user_id, address_line, area_id, secondary_phone, location, updated_at
           )
           VALUES (
             $1,
             $2,
             $3,
             $4,
             CASE WHEN $5::boolean THEN ST_SetSRID(ST_MakePoint($6, $7), 4326)::geography ELSE NULL END,
             NOW()
           )
           ON CONFLICT (user_id) DO UPDATE SET
             address_line = COALESCE($2, user_private_details.address_line),
             area_id = CASE WHEN $8::boolean THEN $3 ELSE user_private_details.area_id END,
             secondary_phone = COALESCE($4, user_private_details.secondary_phone),
             location = CASE
               WHEN $5::boolean THEN ST_SetSRID(ST_MakePoint($6, $7), 4326)::geography
               ELSE user_private_details.location
             END,
             updated_at = NOW()`,
          [
            user.id,
            input.addressLine ?? null,
            input.areaId ?? null,
            input.secondaryPhone ?? null,
            hasCoords,
            input.lng ?? 0,
            input.lat ?? 0,
            input.areaId !== undefined,
          ],
        );
      }

      if (input.notificationPreferences && input.notificationPreferences.length > 0) {
        for (const pref of input.notificationPreferences) {
          await client.query(
            `INSERT INTO public.notification_preferences (
               user_id, event_type, in_app, email, sms, web_push, updated_at
             )
             VALUES ($1, $2, $3, $4, $5, $6, NOW())
             ON CONFLICT (user_id, event_type) DO UPDATE SET
               in_app = EXCLUDED.in_app,
               email = EXCLUDED.email,
               sms = EXCLUDED.sms,
               web_push = EXCLUDED.web_push,
               updated_at = NOW()`,
            [user.id, pref.eventType, pref.inApp, pref.email, pref.sms, pref.webPush],
          );
        }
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
   * Deactivates the user's account immediately, cancels active listings/claims,
   * revokes active sessions, and optionally schedules/executes PII deletion (FR-07, NFR-14, Sec 6.2).
   */
  async deactivateMe(user: AuthenticatedUser, input: DeactivateAccountInput) {
    const now = new Date().toISOString();

    await this.databaseService.withTransaction(async (client) => {
      await client.query(
        `UPDATE public.users
         SET status = 'deactivated',
             deletion_requested_at = CASE WHEN $2::boolean THEN $3::timestamptz ELSE deletion_requested_at END,
             updated_at = $3::timestamptz
         WHERE id = $1`,
        [user.id, input.requestPersonalDataDeletion, now],
      );

      // Cancel open listings if the table exists
      await client.query(
        `DO $$
         BEGIN
           IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'listings') THEN
             UPDATE public.listings
             SET status = 'cancelled', updated_at = NOW()
             WHERE donor_id = '${user.id}' AND status IN ('listed', 'paused');
           END IF;

           IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'claims') THEN
             UPDATE public.claims
             SET status = 'cancelled', cancelled_at = NOW(), updated_at = NOW()
             WHERE recipient_id = '${user.id}' AND status IN ('claimed', 'accepted');
           END IF;
         END $$;`,
      );
    });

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
      deletionRequestedAt: input.requestPersonalDataDeletion ? now : null,
      deactivatedAt: now,
    };
  }

  /**
   * Anonymizes personal fields (`name = 'Deleted User'`, `email = NULL`, `phone = NULL`)
   * and deletes `user_private_details` while keeping user row & handover history intact (NFR-14, Sec 6.2).
   */
  async anonymizeUserPii(userId: string): Promise<{ anonymized: boolean; userId: string }> {
    await this.databaseService.withTransaction(async (client) => {
      await client.query(
        `DELETE FROM public.user_private_details WHERE user_id = $1`,
        [userId],
      );
      await client.query(
        `DELETE FROM public.notification_preferences WHERE user_id = $1`,
        [userId],
      );
      // Verification documents that never received a decision have no retention window, so
      // they would be kept forever once their owner is gone; make them due for the next purge.
      // Documents under an approval or rejection keep their 1-year window (Sec 6.3).
      await client.query(
        `UPDATE public.organization_documents d
         SET expires_retention_at = NOW()
         FROM public.organizations o
         WHERE d.organization_id = o.id
           AND o.owner_user_id = $1
           AND d.purged_at IS NULL
           AND d.expires_retention_at IS NULL`,
        [userId],
      );
      await client.query(
        `UPDATE public.users
         SET name = 'Deleted User',
             email = NULL,
             phone = NULL,
             avatar_url = NULL,
             status = 'deactivated',
             anonymized_at = NOW(),
             updated_at = NOW()
         WHERE id = $1`,
        [userId],
      );
    });

    return { anonymized: true, userId };
  }

  /**
   * Processes accounts whose confirmed deletion request is >= 30 days old (NFR-14).
   */
  async processDueAccountAnonymizations(): Promise<number> {
    const due = await this.databaseService.query<{ id: string }>(
      `SELECT id FROM public.users
       WHERE deletion_requested_at IS NOT NULL
         AND anonymized_at IS NULL
         AND deletion_requested_at <= NOW() - INTERVAL '30 days'`,
    );

    for (const row of due.rows) {
      await this.anonymizeUserPii(row.id);
    }

    return due.rows.length;
  }

  /**
   * A user's public profile (FR-47): name, organization and verified badge, average rating,
   * rating count, completed handovers and recent ratings. Contact details are never shown.
   * Admins, unverified, deactivated and anonymised accounts have no public profile.
   */
  async getPublicProfile(userId: string) {
    const profile = await this.databaseService.query<{
      id: string;
      name: string;
      role: UserRole;
      status: UserStatus;
      donor_type: string | null;
      created_at: string | Date;
      org_name: string | null;
      org_type: string | null;
      org_verified: boolean | null;
      average_rating: number | null;
      rating_count: number;
      completed_handovers: number;
    }>(
      `SELECT u.id, u.name, u.role, u.status, u.donor_type, u.created_at,
         o.name AS org_name, o.org_type, o.verified_badge AS org_verified,
         s.average_rating::float8 AS average_rating, s.rating_count, s.completed_handovers
       FROM public.users u
       LEFT JOIN LATERAL (
         SELECT name, org_type, verified_badge FROM public.organizations
         WHERE owner_user_id = u.id
         ORDER BY verified_badge DESC, created_at
         LIMIT 1
       ) o ON TRUE
       CROSS JOIN LATERAL public.get_public_profile_stats(u.id) s
       WHERE u.id = $1
         AND u.role <> 'admin'
         AND u.anonymized_at IS NULL
         AND u.status NOT IN ('pending_verification', 'deactivated')`,
      [userId],
    );
    const row = profile.rows[0];
    if (!row) {
      throw new NotFoundException({ errorCode: ERROR_CODES.NOT_FOUND, message: 'Profile not found' });
    }

    const ratings = await this.databaseService.query<{
      score: number;
      comment: string | null;
      created_at: string | Date;
      rater_name: string;
    }>(
      `SELECT r.score, r.comment, r.created_at,
         COALESCE(o.name, ru.name) AS rater_name
       FROM public.ratings r
       JOIN public.users ru ON ru.id = r.rater_id
       LEFT JOIN public.claims c ON c.id = r.claim_id AND c.recipient_id = r.rater_id
       LEFT JOIN public.organizations o ON o.id = c.organization_id
       WHERE r.rated_user_id = $1
       ORDER BY r.created_at DESC
       LIMIT 5`,
      [userId],
    );

    return {
      id: row.id,
      name: row.name,
      role: row.role,
      donorType: row.donor_type,
      available: row.status === 'active',
      memberSince: row.created_at,
      organization: row.org_name
        ? { name: row.org_name, type: row.org_type, verified: row.org_verified ?? false }
        : null,
      stats: {
        averageRating: row.average_rating,
        ratingCount: row.rating_count,
        completedHandovers: row.completed_handovers,
      },
      recentRatings: ratings.rows.map((rating) => ({
        score: rating.score,
        comment: rating.comment,
        createdAt: rating.created_at,
        raterName: rating.rater_name,
      })),
    };
  }
}
