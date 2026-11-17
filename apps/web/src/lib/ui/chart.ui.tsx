import * as React from 'react';
import { cn } from '@/lib/utils/cn.utils';

export function ChartContainer({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <div className={cn('w-full rounded-xl border border-slate-200 p-4', className)}>{children}</div>;
}
