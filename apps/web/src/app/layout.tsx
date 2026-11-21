import type { Metadata, Viewport } from 'next';
import * as React from 'react';
import { AppProviders } from '@/lib/components/providers/app-providers.component';
import { SkipLink } from '@/lib/components/public/skip-link.component';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'Shareplat – Food Donation Coordination',
    template: '%s · Shareplat',
  },
  description:
    'Connect surplus-food donors with verified recipient organizations so edible food reaches people in need before it spoils.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#047857',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // `lang` follows the chosen language after hydration (LocaleSync)
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <SkipLink />
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
