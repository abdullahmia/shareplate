import * as React from 'react';
import { ClaimDetailPage } from '@/lib/components/claims/claim-detail-page.component';

export default async function ClaimDetailRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ClaimDetailPage claimId={id} />;
}
