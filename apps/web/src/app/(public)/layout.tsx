import * as React from 'react';

export default function PublicPagesLayout({ children }: { children: React.ReactNode }) {
  return (
    <main id="main-content" className="mx-auto max-w-4xl px-4 py-10 sm:px-8">
      {children}
    </main>
  );
}
