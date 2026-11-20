import type { Paginated } from '@/lib/types/reports.types';

/** Platform-wide totals on the home page (FR-52). */
export interface PublicImpactStats {
  totalMealsShared: number;
  totalKgSaved: number;
  totalHandovers: number;
  activeRecipientOrgs: number;
}

export interface MonthlyImpact {
  /** `YYYY-MM` in Dhaka time. */
  month: string;
  meals: number;
  kg: number;
  handovers: number;
}

/** One completed handover from the impact ledger (FR-48). */
export interface ImpactHistoryItem {
  id: string;
  claimId: string;
  listingId: string;
  completedAt: string;
  listingTitle: string;
  category: { nameEn: string; nameBn: string };
  quantity: number;
  unit: { code: string; nameEn: string; nameBn: string };
  estimatedMeals: number;
  estimatedKg: number;
  /** Donors see the Recipient organization, Recipients the Donor's business or name. */
  counterparty: { userId: string | null; name: string; registrationNumber: string | null };
}

/** `GET /impact/me` (FR-49). */
export interface MyImpact {
  role: 'donor' | 'recipient';
  range: { from: string | null; to: string | null };
  totalMeals: number;
  totalKg: number;
  totalHandovers: number;
  monthly: MonthlyImpact[];
  history: Paginated<ImpactHistoryItem>;
}

export interface ImpactFilters {
  from?: string;
  to?: string;
  page: number;
  limit: number;
}
