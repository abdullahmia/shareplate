import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  type AuthenticatedUser,
  CHAT_WINDOW_HOURS_AFTER_CLOSE,
  type ClaimStatus,
  ERROR_CODES,
  MESSAGE_RETENTION_DAYS,
} from '@shareplate/common';
import type { SendClaimMessageInput } from '@shareplate/validations';
import { DatabaseService } from '../../database/database.service';
import { insertNotifications } from '../listings/listing-notifications';

type Timestamp = string | Date;

interface ChatClaimRow {
  id: string;
  status: ClaimStatus;
  recipient_id: string;
  donor_id: string;
  closed_at: Timestamp | null;
  listing_title: string;
  organization_name: string;
  donor_name: string;
}

interface MessageRow {
  id: string;
  sender_id: string;
  text: string;
  is_read: boolean;
  sent_at: Timestamp;
}

type ChatState =
  | { canSend: true; closesAt: string | null }
  | { canSend: false; closesAt: string | null; reason: 'not_accepted' | 'window_expired' };

/**
 * In-app chat between the Donor and the Recipient of an accepted claim, open until 24 hours
 * after the handover closes (FR-41). Messages are deleted 90 days after the claim ends
 * (Sec 6.3).
 */
@Injectable()
export class MessagesService {
  constructor(private readonly databaseService: DatabaseService) {}

  /** Message history for the claim's parties or an admin, with whether the chat is open. */
  async listMessages(user: AuthenticatedUser, claimId: string) {
    const claim = await this.loadClaim(claimId);
    this.assertCanRead(user, claim);

    const result = await this.databaseService.query<MessageRow>(
      `SELECT id, sender_id, text, is_read, sent_at
       FROM public.messages
       WHERE claim_id = $1
       ORDER BY sent_at ASC, id ASC`,
      [claimId],
    );
    return {
      items: result.rows.map((row) => this.mapMessage(row, user.id)),
      chat: this.chatState(claim),
      participants: {
        recipient: { id: claim.recipient_id, name: claim.organization_name },
        donor: { id: claim.donor_id, name: claim.donor_name },
      },
    };
  }

  /**
   * Sends a message while the chat is open, and tells the other party unless they already
   * have an unread message notification for this claim.
   */
  async sendMessage(user: AuthenticatedUser, claimId: string, input: SendClaimMessageInput) {
    const claim = await this.loadClaim(claimId);
    const isRecipient = claim.recipient_id === user.id;
    if (!isRecipient && claim.donor_id !== user.id) throw this.notParty();

    const chat = this.chatState(claim);
    if (!chat.canSend) {
      throw new ForbiddenException(
        chat.reason === 'window_expired'
          ? {
              errorCode: ERROR_CODES.CHAT_WINDOW_EXPIRED,
              message: `Chat closed ${CHAT_WINDOW_HOURS_AFTER_CLOSE} hours after the handover`,
            }
          : {
              errorCode: ERROR_CODES.FORBIDDEN,
              message:
                claim.status === 'claimed'
                  ? 'Chat opens once the donor accepts the claim'
                  : 'Chat is not available for this claim',
            },
      );
    }

    const message = await this.databaseService.withTransaction(async (client) => {
      const inserted = await client.query<MessageRow>(
        `INSERT INTO public.messages (claim_id, sender_id, text)
         VALUES ($1, $2, $3)
         RETURNING id, sender_id, text, is_read, sent_at`,
        [claimId, user.id, input.text],
      );

      const recipientOfMessage = isRecipient ? claim.donor_id : claim.recipient_id;
      const pending = await client.query(
        `SELECT 1 FROM public.notifications
         WHERE user_id = $1 AND reference_id = $2 AND event_type = 'new_message' AND NOT is_read
         LIMIT 1`,
        [recipientOfMessage, claimId],
      );
      if (pending.rows.length === 0) {
        const sender = isRecipient ? claim.organization_name : claim.donor_name;
        const preview = input.text.length > 120 ? `${input.text.slice(0, 117)}...` : input.text;
        await insertNotifications(client, [
          {
            userId: recipientOfMessage,
            eventType: 'new_message',
            titleEn: `New message about "${claim.listing_title}"`,
            titleBn: `"${claim.listing_title}" নিয়ে নতুন বার্তা`,
            bodyEn: `${sender}: ${preview}`,
            bodyBn: `${sender}: ${preview}`,
            referenceType: 'claim',
            referenceId: claimId,
          },
        ]);
      }
      return inserted.rows[0]!;
    });

    return this.mapMessage(message, user.id);
  }

  /** Marks the other party's messages as read, and the related message notifications. */
  async markRead(user: AuthenticatedUser, claimId: string) {
    const claim = await this.loadClaim(claimId);
    if (claim.recipient_id !== user.id && claim.donor_id !== user.id) throw this.notParty();

    const result = await this.databaseService.query(
      `UPDATE public.messages SET is_read = TRUE
       WHERE claim_id = $1 AND sender_id <> $2 AND NOT is_read`,
      [claimId, user.id],
    );
    await this.databaseService.query(
      `UPDATE public.notifications SET is_read = TRUE, read_at = NOW()
       WHERE user_id = $1 AND reference_id = $2 AND event_type = 'new_message' AND NOT is_read`,
      [user.id, claimId],
    );
    return { updated: result.rowCount ?? 0 };
  }

  /** Deletes messages of claims that ended more than 90 days ago (Sec 6.3). */
  async purgeExpiredMessages(): Promise<number> {
    const result = await this.databaseService.query(
      `DELETE FROM public.messages m
       USING public.claims c
       WHERE c.id = m.claim_id
         AND COALESCE(c.closed_at, c.cancelled_at) < NOW() - make_interval(days => $1)`,
      [MESSAGE_RETENTION_DAYS],
    );
    return result.rowCount ?? 0;
  }

  /**
   * Open while accepted, and for 24 hours after the handover closes (FR-41). Collected
   * claims are closed in the same step, so `closed_at` is set whenever chat can wind down.
   */
  private chatState(claim: Pick<ChatClaimRow, 'status' | 'closed_at'>, now = Date.now()): ChatState {
    if (claim.status === 'accepted') return { canSend: true, closesAt: null };
    if ((claim.status === 'collected' || claim.status === 'closed') && claim.closed_at) {
      const closesAt = new Date(
        new Date(claim.closed_at).getTime() + CHAT_WINDOW_HOURS_AFTER_CLOSE * 3_600_000,
      );
      return now <= closesAt.getTime()
        ? { canSend: true, closesAt: closesAt.toISOString() }
        : { canSend: false, closesAt: closesAt.toISOString(), reason: 'window_expired' };
    }
    return { canSend: false, closesAt: null, reason: 'not_accepted' };
  }

  private async loadClaim(claimId: string): Promise<ChatClaimRow> {
    const result = await this.databaseService.query<ChatClaimRow>(
      `SELECT c.id, c.status, c.recipient_id, l.donor_id, c.closed_at,
         l.title AS listing_title, o.name AS organization_name, du.name AS donor_name
       FROM public.claims c
       JOIN public.listings l ON l.id = c.listing_id
       JOIN public.organizations o ON o.id = c.organization_id
       JOIN public.users du ON du.id = l.donor_id
       WHERE c.id = $1`,
      [claimId],
    );
    const claim = result.rows[0];
    if (!claim) {
      throw new NotFoundException({ errorCode: ERROR_CODES.NOT_FOUND, message: 'Claim not found' });
    }
    return claim;
  }

  private assertCanRead(user: AuthenticatedUser, claim: ChatClaimRow) {
    if (claim.recipient_id !== user.id && claim.donor_id !== user.id && user.role !== 'admin') {
      throw this.notParty();
    }
  }

  private notParty() {
    return new ForbiddenException({
      errorCode: ERROR_CODES.FORBIDDEN,
      message: 'Only the claiming Recipient and the listing Donor can use this chat',
    });
  }

  private mapMessage(row: MessageRow, viewerId: string) {
    return {
      id: row.id,
      senderId: row.sender_id,
      text: row.text,
      isRead: row.is_read,
      sentAt: row.sent_at,
      mine: row.sender_id === viewerId,
    };
  }
}
