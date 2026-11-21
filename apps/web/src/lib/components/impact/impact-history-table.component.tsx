'use client';

import type { SupportedLocale } from '@shareplate/common';
import Link from 'next/link';
import * as React from 'react';
import { ROUTES } from '@/lib/constants/routes.constants';
import type { ImpactHistoryItem } from '@/lib/types/impact.types';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/lib/ui/table.ui';
import { localizedName } from '@/lib/utils/localized-name.utils';
import { formatNumber } from '@/lib/utils/number.utils';

const dateFormat = (locale: SupportedLocale) =>
  new Intl.DateTimeFormat(locale === 'bn' ? 'bn-BD' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Dhaka',
  });

export interface ImpactHistoryTableProps {
  items: ImpactHistoryItem[];
  role: 'donor' | 'recipient';
  locale: SupportedLocale;
}

/** Completed handovers from the impact ledger, newest first (FR-48, FR-49). */
export function ImpactHistoryTable({ items, role, locale }: ImpactHistoryTableProps) {
  const format = dateFormat(locale);
  return (
    <Table aria-label="Completed handovers">
      <TableHeader>
        <TableRow>
          <TableHead>Date</TableHead>
          <TableHead>Food</TableHead>
          <TableHead>{role === 'donor' ? 'Recipient organization' : 'Donor'}</TableHead>
          <TableHead className="text-right">Quantity</TableHead>
          <TableHead className="text-right">Est. meals</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => (
          <TableRow key={item.id}>
            <TableCell className="whitespace-nowrap">{format.format(new Date(item.completedAt))}</TableCell>
            <TableCell>
              <Link href={ROUTES.CLAIM_DETAIL(item.claimId)} className="font-medium text-stone-900 hover:underline">
                {item.listingTitle}
              </Link>
              <span className="block text-xs text-stone-500">{localizedName(item.category, locale)}</span>
            </TableCell>
            <TableCell>
              {item.counterparty.userId ? (
                <Link href={ROUTES.USER_PROFILE(item.counterparty.userId)} className="hover:underline">
                  {item.counterparty.name}
                </Link>
              ) : (
                item.counterparty.name
              )}
              {item.counterparty.registrationNumber && (
                <span className="block text-xs text-stone-500">Reg. No. {item.counterparty.registrationNumber}</span>
              )}
            </TableCell>
            <TableCell className="whitespace-nowrap text-right tabular-nums">
              {formatNumber(item.quantity, locale, 2)} {localizedName(item.unit, locale)}
            </TableCell>
            <TableCell className="text-right tabular-nums">{formatNumber(item.estimatedMeals, locale, 2)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
