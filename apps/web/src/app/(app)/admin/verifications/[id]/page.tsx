import * as React from 'react';
import { VerificationReview } from '@/lib/components/admin/verification-review.component';

export default async function AdminVerificationReviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <VerificationReview organizationId={id} />;
}
