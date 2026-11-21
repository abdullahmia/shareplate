'use client';

import { KeyRound } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { REGISTER_AS } from '@/lib/constants/public-pages.constants';
import { useUiStore } from '@/lib/stores/ui.store';
import { Tabs, tabPanelProps } from '@/lib/ui/tabs.ui';
import { interpolate } from '@/lib/utils/i18n.utils';
import { formatNumber } from '@/lib/utils/number.utils';
import { primaryCtaClass } from './home-page.component';
import { PublicPageIntro } from './public-page-intro.component';

type Role = 'donor' | 'recipient';
const TABS_ID = 'how-it-works';

const isRole = (value: string | null): value is Role => value === 'donor' || value === 'recipient';

/**
 * How It Works (`/how-it-works`): step-by-step walkthroughs for Donors (list → accept claim →
 * confirm handover code) and Recipient Organizations (verify → discover & claim → collect).
 * The chosen tab is kept in `?role=` so a walkthrough can be linked to directly. It is read
 * after hydration, so the page stays fully prerendered (NFR-01).
 */
export function HowItWorksPage() {
  const dictionary = useUiStore((s) => s.dictionary);
  const locale = useUiStore((s) => s.locale);
  const [role, setRole] = React.useState<Role>('donor');
  const t = dictionary.howItWorks;

  React.useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('role');
    if (isRole(fromUrl)) setRole(fromUrl);
  }, []);

  const steps = role === 'donor' ? t.donorSteps : t.recipientSteps;

  const selectRole = (next: string) => {
    if (!isRole(next)) return;
    setRole(next);
    window.history.replaceState(null, '', `?role=${next}`);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-10 px-4 py-10 sm:px-6 sm:py-14">
      <PublicPageIntro title={t.title} lead={t.lead} />

      <div className="space-y-6">
        <Tabs
          label={t.tabsLabel}
          idPrefix={TABS_ID}
          value={role}
          onValueChange={selectRole}
          className="flex w-full sm:inline-flex sm:w-auto [&>button]:flex-1"
          tabs={[
            { value: 'donor', label: t.donorTab },
            { value: 'recipient', label: t.recipientTab },
          ]}
        />

        <div {...tabPanelProps(TABS_ID, role)} className="rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
          <ol className="relative space-y-8 border-l border-stone-900/12 pl-8 sm:pl-10">
            {steps.map((step, index) => (
              <li key={step.title} className="relative">
                <span
                  aria-hidden="true"
                  className="absolute -left-12 top-0 flex h-8 w-8 items-center justify-center rounded-full border border-stone-900/12 bg-white font-mono text-sm font-medium tabular-nums text-stone-700 sm:-left-14"
                >
                  {formatNumber(index + 1, locale)}
                </span>
                <p className="text-sm text-stone-500">
                  {interpolate(t.stepLabel, { number: index + 1 }, locale)}
                </p>
                <h2 className="mt-1 font-display text-xl font-medium text-stone-900">{step.title}</h2>
                <p className="mt-2 text-[15px] leading-7 text-stone-600">{step.body}</p>
              </li>
            ))}
          </ol>
          <div className="mt-8">
            <Link href={REGISTER_AS[role]} className={primaryCtaClass}>
              {role === 'donor' ? dictionary.home.donateCta : dictionary.home.recipientCta}
            </Link>
          </div>
        </div>
      </div>

      <section aria-labelledby="handover-heading" className="flex gap-4 rounded-xl bg-paper p-6">
        <KeyRound aria-hidden="true" strokeWidth={1.5} className="mt-0.5 h-5 w-5 shrink-0 text-stone-500" />
        <div>
          <h2 id="handover-heading" className="text-base font-medium text-stone-900">
            {t.handoverHeading}
          </h2>
          <p className="mt-2 text-[15px] leading-7 text-stone-700">{t.handoverBody}</p>
        </div>
      </section>
    </div>
  );
}
