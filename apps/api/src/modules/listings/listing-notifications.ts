import type { PoolClient } from 'pg';

export interface InAppNotification {
  userId: string;
  eventType:
    | 'listing_expired'
    | 'claim_received'
    | 'claim_accepted'
    | 'claim_declined'
    | 'claim_cancelled'
    | 'pickup_updated'
    | 'handover_completed'
    | 'search_alert_match';
  titleEn: string;
  titleBn: string;
  bodyEn: string;
  bodyBn: string;
  referenceType: 'listing' | 'claim';
  referenceId: string;
}

/**
 * Inserts in-app notifications in one statement (FR-37). Email/SMS delivery (FR-38, FR-39)
 * is dispatched by the notifications pipeline from Spec 07.
 */
export async function insertNotifications(
  client: Pick<PoolClient, 'query'>,
  notifications: InAppNotification[],
): Promise<void> {
  if (notifications.length === 0) return;

  const column = <K extends keyof InAppNotification>(key: K) => notifications.map((n) => n[key]);
  await client.query(
    `INSERT INTO public.notifications (
       user_id, event_type, title_en, title_bn, body_en, body_bn, reference_type, reference_id,
       channels_dispatched
     )
     SELECT u.user_id, u.event_type, u.title_en, u.title_bn, u.body_en, u.body_bn,
       u.reference_type, u.reference_id, '{in_app}'
     FROM unnest(
       $1::uuid[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::uuid[]
     ) AS u(user_id, event_type, title_en, title_bn, body_en, body_bn, reference_type, reference_id)`,
    [
      column('userId'),
      column('eventType'),
      column('titleEn'),
      column('titleBn'),
      column('bodyEn'),
      column('bodyBn'),
      column('referenceType'),
      column('referenceId'),
    ],
  );
}
