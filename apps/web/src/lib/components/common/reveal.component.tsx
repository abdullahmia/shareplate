'use client';

import * as React from 'react';
import { useInView } from '@/lib/hooks/use-in-view.hook';
import { cn } from '@/lib/utils/cn.utils';

type RevealProps<T extends React.ElementType> = {
  as?: T;
  /** Stagger in milliseconds, e.g. `index * 100` for items of a list. */
  delay?: number;
  className?: string;
  children?: React.ReactNode;
} & Omit<React.ComponentPropsWithoutRef<T>, 'as' | 'className' | 'children'>;

/**
 * Fades and lifts its content in the first time it scrolls into view. The `.reveal` styles in
 * `globals.css` keep content visible without JavaScript and for reduced-motion users.
 */
export function Reveal<T extends React.ElementType = 'div'>({
  as,
  delay = 0,
  className,
  children,
  style,
  ...rest
}: RevealProps<T>) {
  const Component = (as ?? 'div') as React.ElementType;
  const { ref, inView } = useInView<HTMLElement>();

  return (
    <Component
      ref={ref}
      data-visible={inView}
      className={cn('reveal', className)}
      style={{ ...(style as React.CSSProperties), '--reveal-delay': `${delay}ms` } as React.CSSProperties}
      {...rest}
    >
      {children}
    </Component>
  );
}
