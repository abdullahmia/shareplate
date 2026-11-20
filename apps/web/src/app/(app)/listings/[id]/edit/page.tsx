import * as React from 'react';
import { EditListingPage } from '@/lib/components/listings/edit-listing-page.component';

export default async function EditListingRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditListingPage listingId={id} />;
}
