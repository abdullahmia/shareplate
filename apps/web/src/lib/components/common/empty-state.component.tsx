import type { LucideIcon } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils/cn.utils';

export interface EmptyStateProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
  icon?: LucideIcon;
  /** `inline` sits inside a panel without its own border. */
  variant?: 'default' | 'inline';
}

export function EmptyState({ title, description, action, icon: Icon, variant = 'default' }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center',
        variant === 'default' ? 'rounded-xl border border-dashed border-stone-900/15 bg-white px-6 py-14' : 'px-4 py-10',
      )}
    >
      {Icon ? (
        <span aria-hidden="true" className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-stone-100 text-stone-500">
          <Icon strokeWidth={1.5} className="h-5 w-5" />
        </span>
      ) : null}
      <h3 className="text-base font-medium text-stone-900">{title}</h3>
      {description && <p className="mt-2 max-w-sm text-sm leading-6 text-stone-600">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
