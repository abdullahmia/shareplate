import * as React from 'react';
import { cn } from '@/lib/utils/cn.utils';

export function DropdownMenu({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn('relative inline-block text-left', className)}>{children}</div>;
}
