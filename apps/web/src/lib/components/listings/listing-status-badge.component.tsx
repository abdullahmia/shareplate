import type { ListingStatus } from '@shareplate/common';
import * as React from 'react';
import { LISTING_STATUS_LABELS } from '@/lib/constants/listings.constants';
import { Badge } from '@/lib/ui/badge.ui';

export function ListingStatusBadge({ status }: { status: ListingStatus }) {
  const { label, variant } = LISTING_STATUS_LABELS[status];
  return <Badge variant={variant}>{label}</Badge>;
}
