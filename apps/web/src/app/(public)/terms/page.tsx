import type { Metadata } from 'next';
import * as React from 'react';
import { LegalPage } from '@/lib/components/public/legal-page.component';

export const metadata: Metadata = {
  title: 'Terms of Use',
  description: 'The rules for using Shareplat, including donor responsibility for food safety.',
};

export default function TermsRoute() {
  return <LegalPage document="terms" />;
}
