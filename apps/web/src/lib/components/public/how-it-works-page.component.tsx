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
          <ol className="relative space-y-6 border-l-2 border-emerald-200 pl-6 sm:pl-8">
            {steps.map((step, index) => (
              <li key={step.title} className="relative">
                <span
                  aria-hidden="true"
                  className="absolute -left-[2.35rem] top-0 flex h-8 w-8 items-center justify-center rounded-full bg-emerald-700 text-sm font-bold text-white sm:-left-[2.85rem]"
                >
                  {formatNumber(index + 1, locale)}
                </span>
                <p className="text-sm font-semibold uppercase tracking-wide text-emerald-800">
                  {interpolate(t.stepLabel, { number: index + 1 }, locale)}
                </p>
                <h2 className="mt-1 text-xl font-semibold text-slate-900">{step.title}</h2>
                <p className="mt-2 leading-relaxed text-slate-700">{step.body}</p>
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

      <section aria-labelledby="handover-heading" className="flex gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-6">
        <KeyRound aria-hidden="true" className="h-8 w-8 shrink-0 text-amber-800" />
        <div>
          <h2 id="handover-heading" className="text-lg font-semibold text-amber-950">
            {t.handoverHeading}
          </h2>
          <p className="mt-1 leading-relaxed text-amber-950">{t.handoverBody}</p>
        </div>
      </section>
    </div>
  );
}
