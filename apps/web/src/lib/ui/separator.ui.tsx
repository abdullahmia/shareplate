import * as React from 'react';
import { cn } from '@/lib/utils/cn.utils';

export function Separator({ className, ...props }: React.HTMLAttributes<HTMLHRElement>) {
  return <hr className={cn('border-stone-200', className)} {...props} />;
}
