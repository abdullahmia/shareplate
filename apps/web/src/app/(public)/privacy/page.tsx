import type { Metadata } from 'next';
import * as React from 'react';
import { LegalPage } from '@/lib/components/public/legal-page.component';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'What personal data Shareplat collects, who can see it, how long it is kept and your rights.',
};

export default function PrivacyRoute() {
  return <LegalPage document="privacy" />;
}
