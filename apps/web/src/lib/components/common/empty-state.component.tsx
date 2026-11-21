import * as React from 'react';

export interface EmptyStateProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-stone-900/15 bg-white px-6 py-12 text-center">
      <h3 className="text-base font-medium text-stone-900">{title}</h3>
      {description && <p className="mt-2 max-w-sm text-sm leading-6 text-stone-600">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
