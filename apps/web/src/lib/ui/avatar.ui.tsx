import * as React from 'react';
import { cn } from '@/lib/utils/cn.utils';
import { getInitials } from '@/lib/utils/initials.utils';

export interface AvatarProps extends React.HTMLAttributes<HTMLDivElement> {
  name: string;
  src?: string | null;
}

export function Avatar({ name, src, className, ...props }: AvatarProps) {
  return (
    <div
      className={cn(
        'inline-flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-stone-100 text-xs font-medium text-stone-700 ring-1 ring-inset ring-stone-900/8',
        className,
      )}
      {...props}
    >
      {src ? <img src={src} alt={name} className="h-full w-full object-cover" /> : getInitials(name)}
    </div>
  );
}
