import type { Metadata } from 'next';
import * as React from 'react';
import { HowItWorksPage } from '@/lib/components/public/how-it-works-page.component';

export const metadata: Metadata = {
  title: 'How It Works',
  description:
    'Step-by-step guides for donors and recipient organizations: list, claim and hand over food with a one-time code.',
};

export default function HowItWorksRoute() {
  return <HowItWorksPage />;
}
