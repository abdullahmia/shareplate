import * as React from 'react';

export interface PublicPageIntroProps {
  title: string;
  lead?: string;
  children?: React.ReactNode;
}

/** The single `h1` and lead paragraph that open each public page (NFR-16). */
export function PublicPageIntro({ title, lead, children }: PublicPageIntroProps) {
  return (
    <header className="space-y-3 border-b border-slate-200 pb-8">
      <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">{title}</h1>
      {lead && <p className="max-w-3xl text-base leading-relaxed text-slate-700 sm:text-lg">{lead}</p>}
      {children}
    </header>
  );
}
