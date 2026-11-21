import * as React from 'react';
import { PublicFooter } from '@/lib/components/public/public-footer.component';
import { PublicHeader } from '@/lib/components/public/public-header.component';

/** Shell of the public pages (FR-58): header with language toggle, main content, footer. */
export default function PublicPagesLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <PublicHeader />
      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        {children}
      </main>
      <PublicFooter />
    </div>
  );
}
