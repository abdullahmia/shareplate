import {
  CLAIM_STATUSES,
  LISTING_STATUSES,
  USER_ROLES,
  USER_STATUSES,
  VERIFICATION_STATUSES,
} from '@shareplate/common';
import { pgEnum } from 'drizzle-orm/pg-core';

// Postgres enum types created in migration 0001_extensions_and_enums.sql
export const userRoleEnum = pgEnum('user_role', USER_ROLES);
export const userStatusEnum = pgEnum('user_status', USER_STATUSES);
export const verificationStatusEnum = pgEnum('verification_status', VERIFICATION_STATUSES);
export const listingStatusEnum = pgEnum('listing_status', LISTING_STATUSES);
export const claimStatusEnum = pgEnum('claim_status', CLAIM_STATUSES);
