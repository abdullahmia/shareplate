import type { Metadata } from 'next';
import * as React from 'react';
import { FaqPage } from '@/lib/components/public/faq-page.component';

export const metadata: Metadata = {
  title: 'Frequently asked questions',
  description: 'Answers about donating, claiming, food safety and organization verification on Shareplat.',
};

export default function FaqRoute() {
  return <FaqPage />;
}
