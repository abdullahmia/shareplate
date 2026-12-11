'use client';

import { usePathname } from 'next/navigation';
import * as React from 'react';
import { NAV_ITEMS, NAV_SECTIONS } from '@/lib/constants/nav.constants';
import { useGetMyOrganization } from '@/lib/services/organizations/use-get-my-organization.service';
import { useSessionStore } from '@/lib/stores/session.store';
import { useUiStore } from '@/lib/stores/ui.store';
import { Skeleton } from '@/lib/ui/skeleton.ui';
import { NavLink } from './nav-link.component';

const matches = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

export function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const user = useSessionStore((s) => s.user);
  const nav = useUiStore((s) => s.dictionary.nav);
  const pathname = usePathname() ?? '';
  const isDonor = user?.role === 'donor';
  const { data: organization } = useGetMyOrganization({ enabled: isDonor });
  const isVerifiedDonor = isDonor && organization?.verificationStatus === 'approved';

  if (!user) {
    return (
      <nav aria-label={nav.mainLabel} aria-busy="true" className="space-y-2 px-1">
        {Array.from({ length: 5 }).map((_, index) => (
          <Skeleton key={index} className="h-9 w-full rounded-lg" />
        ))}
      </nav>
    );
  }

  const visibleItems = NAV_ITEMS.filter(
    (item) =>
      item.roles.includes(user.role) &&
      (!item.requiresVerifiedDonor || isVerifiedDonor),
  );
  // Only the most specific match is active, so /listings/new does not also light up /listings
  const activeHref = visibleItems
    .filter((item) => matches(pathname, item.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <nav aria-label={nav.mainLabel} className="space-y-6">
      {NAV_SECTIONS.map(({ section, labelKey }) => {
        const items = visibleItems.filter((item) => item.section === section);
        if (items.length === 0) return null;
        return (
          <div key={section}>
            {labelKey ? <p className="mb-2 px-3 text-xs font-medium text-stone-500">{nav[labelKey]}</p> : null}
            <ul className="space-y-0.5">
              {items.map((item) => (
                <li key={item.href}>
                  <NavLink
                    href={item.href}
                    label={nav[item.key]}
                    icon={item.icon}
                    active={item.href === activeHref}
                    onNavigate={onNavigate}
                  />
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
