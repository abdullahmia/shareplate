import * as React from 'react';
import { ErrorState } from '@/lib/components/common/error-state.component';

export function ShellError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="p-6">
      <ErrorState message={message} onRetry={onRetry} />
    </div>
  );
}
