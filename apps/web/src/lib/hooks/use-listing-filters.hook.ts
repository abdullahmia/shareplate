'use client';

import { useState } from 'react';
import { DEFAULT_DISCOVERY_RADIUS_KM } from '@/lib/constants/listings.constants';

export function useListingFilters() {
  const [categoryId, setCategoryId] = useState<string | undefined>(undefined);
  const [radiusKm, setRadiusKm] = useState<number>(DEFAULT_DISCOVERY_RADIUS_KM);
  const [dietaryTags, setDietaryTags] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<'distance' | 'expires_at'>('expires_at');

  return {
    categoryId,
    radiusKm,
    dietaryTags,
    sortBy,
    setCategoryId,
    setRadiusKm,
    setDietaryTags,
    setSortBy,
  };
}
