import * as React from 'react';

export interface PublicPageIntroProps {
  title: string;
  lead?: string;
  children?: React.ReactNode;
}

/** The single `h1` and lead paragraph that open each public page (NFR-16). */
export function PublicPageIntro({ title, lead, children }: PublicPageIntroProps) {
  return (
    <header className="space-y-4 border-b border-stone-900/8 pb-10">
      <h1 className="font-display text-4xl font-medium leading-tight text-stone-900 sm:text-5xl sm:tracking-[-0.02em]">{title}</h1>
      {lead && <p className="max-w-2xl text-lg leading-8 text-stone-600">{lead}</p>}
      {children}
    </header>
  );
}
