'use client';

import { useSearchParams } from 'next/navigation';
import * as React from 'react';
import { ListingDetailView } from './listing-detail-view.component';

export function ListingDetailPage({ listingId }: { listingId: string }) {
  const params = useSearchParams();
  const notice = params.get('published')
    ? 'Your listing is live. Recipients nearby can now find and claim it.'
    : params.get('saved')
      ? 'Your changes have been saved.'
      : null;
  return <ListingDetailView listingId={listingId} notice={notice} />;
}
