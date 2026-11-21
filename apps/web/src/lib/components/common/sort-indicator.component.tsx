import * as React from 'react';

export function SortIndicator({ direction }: { direction?: 'asc' | 'desc' | null }) {
  if (!direction) return <span className="ml-1 text-stone-400">↕</span>;
  return <span className="ml-1 text-stone-800">{direction === 'asc' ? '↑' : '↓'}</span>;
}
