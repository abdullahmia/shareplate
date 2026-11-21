import { PUBLIC_IMPACT_CACHE_TTL_SECONDS } from '@shareplate/common';
import * as React from 'react';
import { HomePage } from '@/lib/components/public/home-page.component';
import { serverApiUrl } from '@/lib/config/env.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import type { PublicImpactStats } from '@/lib/types/impact.types';

/** Regenerated in the background at most every 5 minutes, like the API's cache (ISR, NFR-01). */
export const revalidate = 300;

const STATS_TIMEOUT_MS = 2_500;

/**
 * Live totals for the server-rendered page (FR-52). If the API is slow or down (e.g. during
 * a build), the page renders without them and the browser fetches them instead.
 */
async function getPublicImpact(): Promise<PublicImpactStats | null> {
  try {
    const response = await fetch(`${serverApiUrl}${ENDPOINTS.IMPACT.PUBLIC}`, {
      next: { revalidate: PUBLIC_IMPACT_CACHE_TTL_SECONDS },
      signal: AbortSignal.timeout(STATS_TIMEOUT_MS),
    });
    return response.ok ? ((await response.json()) as PublicImpactStats) : null;
  } catch {
    return null;
  }
}

export default async function Home() {
  const stats = await getPublicImpact();
  return <HomePage initialStats={stats} />;
}
