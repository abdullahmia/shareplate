import * as React from 'react';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { ListingDetailPage } from '@/lib/components/listings/listing-detail-page.component';

export default async function ListingDetailRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <React.Suspense fallback={<LoadingSkeleton rows={5} />}>
      <ListingDetailPage listingId={id} />
    </React.Suspense>
  );
}
