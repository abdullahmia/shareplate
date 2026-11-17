import * as React from 'react';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';

export function ShellSkeleton() {
  return (
    <div className="p-6">
      <LoadingSkeleton rows={4} />
    </div>
  );
}
