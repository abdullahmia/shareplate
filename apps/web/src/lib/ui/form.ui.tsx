import * as React from 'react';
import { cn } from '@/lib/utils/cn.utils';

export function Form({ className, ...props }: React.FormHTMLAttributes<HTMLFormElement>) {
  return <form className={cn('space-y-4', className)} {...props} />;
}
