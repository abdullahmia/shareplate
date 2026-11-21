'use client';

import type { ClaimStatus } from '@shareplate/common';
import * as React from 'react';
import { CLAIM_STATUS_VARIANTS } from '@/lib/constants/listings.constants';
import { useUiStore } from '@/lib/stores/ui.store';
import { Badge } from '@/lib/ui/badge.ui';

export function ClaimStatusBadge({ status }: { status: ClaimStatus }) {
  const label = useUiStore((s) => s.dictionary.status.claim[status]);
  return <Badge variant={CLAIM_STATUS_VARIANTS[status]}>{label}</Badge>;
}
