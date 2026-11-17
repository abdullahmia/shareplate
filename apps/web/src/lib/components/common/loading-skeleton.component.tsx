import * as React from 'react';
import { Skeleton } from '@/lib/ui/skeleton.ui';

export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: rows }).map((_, idx) => (
        <Skeleton key={idx} className="h-14 w-full" />
      ))}
    </div>
  );
}
