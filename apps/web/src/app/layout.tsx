import type { Metadata, Viewport } from 'next';
import { Bricolage_Grotesque, Hind_Siliguri } from 'next/font/google';
import * as React from 'react';
import { AppProviders } from '@/lib/components/providers/app-providers.component';
import { SkipLink } from '@/lib/components/public/skip-link.component';
import './globals.css';

/** Display face for headings (`font-display`); Hind Siliguri covers Bangla glyphs it lacks. */
const bricolage = Bricolage_Grotesque({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-bricolage',
  display: 'swap',
});

const hindSiliguri = Hind_Siliguri({
  subsets: ['bengali'],
  weight: ['500', '600', '700'],
  variable: '--font-hind-siliguri',
  display: 'swap',
});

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
    <html lang="en" className={`${bricolage.variable} ${hindSiliguri.variable}`}>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <SkipLink />
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
