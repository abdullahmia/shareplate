import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '@shareplate/common';
import type { PoolClient } from 'pg';
import { DatabaseService } from '../../database/database.service';

export interface RecordedHandover {
  estimatedMeals: number;
  estimatedKg: number;
}

@Injectable()
export class ImpactService {
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Writes the immutable ledger row for a completed handover (FR-48) inside the caller's
   * confirm-handover transaction, converting the quantity with the unit's current rates
   * (FR-50). Later rate changes never alter recorded rows.
   */
  async recordCompletedHandover(
    client: Pick<PoolClient, 'query'>,
    claimId: string,
  ): Promise<RecordedHandover> {
    const result = await client.query<{ estimated_meals: number; estimated_kg: number }>(
      `INSERT INTO public.handover_ledger (
         claim_id, listing_id, donor_id, donor_org_id, recipient_id, recipient_org_id,
         category_id, area_id, quantity, unit_id, estimated_meals, estimated_kg
       )
       SELECT c.id, l.id, l.donor_id,
         (SELECT o.id FROM public.organizations o
          WHERE o.owner_user_id = l.donor_id AND o.org_role = 'donor'
          ORDER BY o.created_at
          LIMIT 1),
         c.recipient_id, c.organization_id, l.category_id, l.area_id, c.quantity, l.unit_id,
         ROUND(c.quantity * mu.meals_per_unit, 2), ROUND(c.quantity * mu.kg_per_unit, 2)
       FROM public.claims c
       JOIN public.listings l ON l.id = c.listing_id
       JOIN public.measurement_units mu ON mu.id = l.unit_id
       WHERE c.id = $1
       RETURNING estimated_meals::float8 AS estimated_meals, estimated_kg::float8 AS estimated_kg`,
      [claimId],
    );
    const row = result.rows[0];
    return { estimatedMeals: row?.estimated_meals ?? 0, estimatedKg: row?.estimated_kg ?? 0 };
  }

  async getPublicStats() {
    return {
      totalMealsShared: 0,
      totalKgSaved: 0,
      totalHandovers: 0,
      activeRecipientOrgs: 0,
    };
  }

  async getMyStats(user: AuthenticatedUser) {
    return {
      userId: user.id,
      totalMeals: 0,
      totalKg: 0,
      totalHandovers: 0,
      history: [],
    };
  }
}
