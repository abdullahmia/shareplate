import type { ClaimStatus } from '@shareplate/common';
import * as React from 'react';
import { CLAIM_STATUS_LABELS } from '@/lib/constants/listings.constants';
import { Badge } from '@/lib/ui/badge.ui';

export function ClaimStatusBadge({ status }: { status: ClaimStatus }) {
  const { label, variant } = CLAIM_STATUS_LABELS[status];
  return <Badge variant={variant}>{label}</Badge>;
}
