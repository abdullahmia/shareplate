import type { Metadata } from 'next';
import * as React from 'react';
import { AppProviders } from '@/lib/components/providers/app-providers.component';
import './globals.css';

export const metadata: Metadata = {
  title: 'Shareplat – Food Donation Coordination',
  description:
    'Connect surplus-food donors with verified recipient organizations so edible food reaches people in need before it spoils.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-emerald-700 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
        >
          Skip to main content
        </a>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
