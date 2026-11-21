import type { Metadata } from 'next';
import * as React from 'react';
import { ContactPage } from '@/lib/components/public/contact-page.component';

export const metadata: Metadata = {
  title: 'Contact us',
  description:
    'Send a message to the Shareplat team, or find out what to do in a food-safety emergency.',
};

export default function ContactRoute() {
  return <ContactPage />;
}
