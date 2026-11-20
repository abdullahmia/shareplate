import * as React from 'react';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { NewListingPage } from '@/lib/components/listings/new-listing-page.component';

export default function NewListingRoute() {
  return (
    <React.Suspense fallback={<LoadingSkeleton rows={5} />}>
      <NewListingPage />
    </React.Suspense>
  );
}
