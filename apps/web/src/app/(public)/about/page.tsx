import type { Metadata } from 'next';
import * as React from 'react';
import { AboutPage } from '@/lib/components/public/about-page.component';

export const metadata: Metadata = {
  title: 'About Shareplat',
  description:
    'Our mission: get surplus food to verified organizations that feed people in need, quickly and safely.',
};

export default function AboutRoute() {
  return <AboutPage />;
}
