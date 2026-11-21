'use client';

import type { ListingStatus } from '@shareplate/common';
import * as React from 'react';
import { LISTING_STATUS_VARIANTS } from '@/lib/constants/listings.constants';
import { useUiStore } from '@/lib/stores/ui.store';
import { Badge } from '@/lib/ui/badge.ui';

export function ListingStatusBadge({ status }: { status: ListingStatus }) {
  const label = useUiStore((s) => s.dictionary.status.listing[status]);
  return <Badge variant={LISTING_STATUS_VARIANTS[status]}>{label}</Badge>;
}
