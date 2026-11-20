import * as React from 'react';
import { PublicProfileCard } from '@/lib/components/profile/public-profile-card.component';

export default async function PublicProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PublicProfileCard userId={id} />;
}
