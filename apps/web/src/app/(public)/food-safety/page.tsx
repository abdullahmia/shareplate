import type { Metadata } from 'next';
import * as React from 'react';
import { FoodSafetyPage } from '@/lib/components/public/food-safety-page.component';

export const metadata: Metadata = {
  title: 'Food-Safety Guidelines',
  description:
    'The rules every Shareplat donor confirms before sharing food: what can be listed, temperatures, labelling and prohibited items.',
};

export default function FoodSafetyRoute() {
  return <FoodSafetyPage />;
}
