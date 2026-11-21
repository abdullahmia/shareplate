'use client';

import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  HandHeart,
  KeyRound,
  Lock,
  MapPin,
  ShieldCheck,
  Store,
} from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { PublicImpactBanner } from '@/lib/components/impact/public-impact-banner.component';
import { REGISTER_AS } from '@/lib/constants/public-pages.constants';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useUiStore } from '@/lib/stores/ui.store';
import type { PublicImpactStats } from '@/lib/types/impact.types';
import { cn } from '@/lib/utils/cn.utils';
import { interpolate } from '@/lib/utils/i18n.utils';
import { formatNumber } from '@/lib/utils/number.utils';

const TRUST_ICONS = [ShieldCheck, ClipboardCheck, Lock, KeyRound];
/** The trust point about one-time codes, the only one that shows the code itself. */
const CODE_BADGE_INDEX = 3;
const SAMPLE_CODE = [4, 8, 2, 9];
const ICON = 'h-4 w-4 shrink-0';

export const primaryCtaClass =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-[10px] bg-emerald-700 px-5 text-[15px] font-medium text-white transition-[background-color,transform] duration-150 ease-calm hover:bg-emerald-800 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2';
export const secondaryCtaClass =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-[10px] border border-ink/12 bg-white px-5 text-[15px] font-medium text-ink transition-[background-color,border-color,transform] duration-150 ease-calm hover:border-ink/20 hover:bg-paper-raised/60 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2';
const textLinkClass =
  'inline-flex items-center gap-2 rounded-sm text-[15px] font-medium text-ink underline decoration-ink/25 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2';

/** The dual "donate / register as recipient" calls to action (FR-58). */
export function RegisterCtas({ className }: { className?: string }) {
  const home = useUiStore((s) => s.dictionary.home);
  return (
    <div className={className ?? 'flex flex-col justify-center gap-3 sm:flex-row'}>
      <Link href={REGISTER_AS.donor} className={primaryCtaClass}>
        {home.donateCta}
        <ArrowRight aria-hidden="true" strokeWidth={1.5} className={ICON} />
      </Link>
      <Link href={REGISTER_AS.recipient} className={secondaryCtaClass}>
        {home.recipientCta}
      </Link>
    </div>
  );
}

/** Section title and lead, shared by every section below the hero. */
function SectionHeading({ id, title, lead, className }: { id: string; title: string; lead?: string; className?: string }) {
  return (
    <div className={cn('max-w-xl', className)}>
      <h2 id={id} className="font-display text-3xl font-medium text-ink sm:text-4xl sm:tracking-[-0.02em]">
        {title}
      </h2>
      {lead ? <p className="mt-4 text-base leading-7 text-ink-2 sm:text-lg sm:leading-8">{lead}</p> : null}
    </div>
  );
}

/** The handover code as keycaps, numerals in the active language. Shareplat's signature detail. */
function HandoverCode() {
  const locale = useUiStore((s) => s.locale);
  return (
    <div className="flex gap-2">
      {SAMPLE_CODE.map((digit, index) => (
        <span
          key={index}
          className="flex h-10 w-9 items-center justify-center rounded-md border border-ink/12 bg-white font-mono text-lg font-medium tabular-nums text-ink shadow-[inset_0_-2px_0_rgb(31_27_22/0.08)]"
        >
          {formatNumber(digit, locale)}
        </span>
      ))}
    </div>
  );
}

/** Static street map behind the hero slip: a few roads and the route from shelter to donor. */
function PickupMap() {
  return (
    <>
      <svg
        className="absolute inset-0 h-full w-full text-white"
        viewBox="0 0 400 560"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <g stroke="currentColor" strokeLinecap="round" opacity="0.07">
          <path d="M-20 70 L420 40" strokeWidth="16" />
          <path d="M-20 250 C 110 230, 250 290, 420 250" strokeWidth="20" />
          <path d="M90 -20 L130 580" strokeWidth="14" />
          <path d="M310 -20 C 290 160, 340 330, 300 580" strokeWidth="16" />
        </g>
        <g stroke="currentColor" strokeLinecap="round" opacity="0.045">
          <path d="M-20 160 L420 175" strokeWidth="7" />
          <path d="M210 -20 L190 580" strokeWidth="7" />
          <path d="M-20 400 L420 380" strokeWidth="9" />
          <path d="M-20 500 L420 520" strokeWidth="6" />
          <path d="M30 -20 L60 580" strokeWidth="5" />
        </g>
      </svg>
      {/* Route band: endpoints sit at the same percentages as the pins below */}
      <div className="absolute inset-x-0 top-0 h-28 sm:h-32">
        <svg className="h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" fill="none">
          <path
            d="M18 40 C 30 85, 48 20, 60 55 S 76 70, 82 38"
            stroke="#6ee7b7"
            strokeOpacity="0.75"
            strokeWidth="2.5"
            strokeDasharray="1 7"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <span className="absolute left-[18%] top-[40%] flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-emerald-300 text-forest ring-4 ring-forest">
          <HandHeart strokeWidth={1.75} className={ICON} />
        </span>
        <span className="absolute left-[82%] top-[38%] flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-stone-800 ring-4 ring-forest">
          <Store strokeWidth={1.75} className={ICON} />
        </span>
      </div>
    </>
  );
}

/**
 * Product preview in the hero: one listing as a pickup slip, from post to accepted claim to the
 * handover code on its tear-off, over the route the shelter takes to collect it. Hidden from
 * assistive tech; the copy beside it says it all.
 */
function PickupSlip() {
  const locale = useUiStore((s) => s.locale);
  const visual = useUiStore((s) => s.dictionary.home.heroVisual);

  return (
    <div
      aria-hidden="true"
      className="relative mx-auto flex w-full max-w-md select-none items-end overflow-hidden rounded-[24px] bg-forest px-5 pb-5 pt-28 sm:px-8 sm:pb-8 sm:pt-32 lg:max-w-none"
    >
      <PickupMap />
      <div className="animate-rise-in relative w-full rounded-2xl bg-paper-card shadow-[0_2px_4px_rgb(0_0_0/0.12),0_24px_48px_rgb(0_0_0/0.28)] [animation-delay:60ms] lg:-rotate-1">
        <div className="space-y-6 p-6">
          <div className="flex items-center justify-between gap-4 text-xs text-ink-3">
            <span>{visual.listingTag}</span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck strokeWidth={1.5} className={ICON} />
              {visual.safetyChecked}
            </span>
          </div>

          <div>
            <p className="font-display text-2xl font-medium text-ink">{visual.listingTitle}</p>
            <ul className="mt-3 space-y-2 text-sm text-ink-2">
              <li className="flex items-center gap-2">
                <MapPin strokeWidth={1.5} className={cn(ICON, 'text-ink-3')} />
                {visual.listingMeta}
              </li>
              <li className="flex items-center gap-2">
                <Clock strokeWidth={1.5} className={cn(ICON, 'text-ink-3')} />
                {visual.pickupWindow}
              </li>
            </ul>
          </div>

          <div className="flex items-center gap-3 rounded-[10px] bg-paper p-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-300 text-forest">
              <HandHeart strokeWidth={1.75} className={ICON} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink">{visual.claimTitle}</p>
              <p className="truncate text-xs text-ink-2">{visual.claimBody}</p>
            </div>
          </div>
        </div>

        {/* Tear-off stub: a dashed fold with a notch cut out of each edge */}
        <div className="relative border-t border-dashed border-ink/20 p-6">
          <span className="absolute -left-2.5 -top-2.5 h-5 w-5 rounded-full bg-forest" />
          <span className="absolute -right-2.5 -top-2.5 h-5 w-5 rounded-full bg-forest" />
          <p className="text-xs text-ink-3">{visual.codeLabel}</p>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
            <HandoverCode />
            <div className="text-right">
              <p className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700">
                <CheckCircle2 strokeWidth={1.5} className={ICON} />
                {visual.handoverDone}
              </p>
              <p className="mt-1 font-mono text-xs tabular-nums text-ink-3">
                {interpolate(visual.mealsCounted, { meals: 25 }, locale)}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Hero() {
  const home = useUiStore((s) => s.dictionary.home);
  const locale = useUiStore((s) => s.locale);

  return (
    <section className="border-b border-ink/8">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-12 sm:px-6 sm:py-16 lg:min-h-[calc(100svh-4rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:gap-16 lg:py-20">
        <div className="animate-rise-in">
          <h1
            className={cn(
              'font-display text-4xl font-medium text-ink sm:text-5xl lg:text-[64px]',
              locale === 'bn' ? 'leading-[1.3]' : 'leading-[1.05] sm:tracking-[-0.02em] lg:tracking-[-0.03em]',
            )}
          >
            {home.heroTitle}
          </h1>
          <p className="mt-6 max-w-[36rem] text-lg leading-8 text-ink-2">{home.heroSubtitle}</p>
          <RegisterCtas className="mt-10 flex flex-col gap-3 sm:flex-row" />
        </div>

        <PickupSlip />
      </div>
    </section>
  );
}

/** Who takes part, as one quiet line of names. */
function WhoShares() {
  const home = useUiStore((s) => s.dictionary.home);
  const headingId = React.useId();

  return (
    <section aria-labelledby={headingId} className="border-b border-ink/8">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-10 sm:px-6 lg:flex-row lg:items-baseline lg:gap-12">
        <h2 id={headingId} className="shrink-0 text-sm font-medium text-ink">
          {home.marqueeLabel}
        </h2>
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-[15px] text-ink-2">
          {home.marqueeItems.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Step 1: the listing a donor posts. */
function ListVignette() {
  const visual = useUiStore((s) => s.dictionary.home.heroVisual);
  return (
    <div className="w-full max-w-[16rem] space-y-2">
      <div className="rounded-lg border border-ink/10 bg-white px-3 py-2 text-sm font-medium text-ink">{visual.listingTitle}</div>
      <div className="flex gap-2">
        <div className="flex-1 truncate rounded-lg border border-ink/10 bg-white px-3 py-2 text-xs text-ink-2">{visual.listingMeta}</div>
      </div>
      <div className="flex items-center gap-2 rounded-lg border border-ink/10 bg-white px-3 py-2 text-xs text-ink-2">
        <Clock strokeWidth={1.5} className="h-3.5 w-3.5 shrink-0 text-ink-3" />
        <span className="truncate">{visual.pickupWindow}</span>
      </div>
    </div>
  );
}

/** Step 2: a verified organization's claim. */
function ClaimVignette() {
  const visual = useUiStore((s) => s.dictionary.home.heroVisual);
  return (
    <div className="w-full max-w-[16rem] rounded-xl border border-ink/10 bg-white p-3 shadow-[0_8px_24px_rgb(31_27_22/0.06)]">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-paper-raised font-display text-xs font-medium text-ink-2">
          AS
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-ink">{visual.claimBody}</p>
          <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-emerald-700">
            <BadgeCheck strokeWidth={1.5} className="h-3.5 w-3.5" />
            {visual.claimTitle}
          </p>
        </div>
      </div>
    </div>
  );
}

/** Step 3: the one-time code that closes the handover. */
function CodeVignette() {
  const visual = useUiStore((s) => s.dictionary.home.heroVisual);
  return (
    <div className="flex flex-col items-center gap-3">
      <HandoverCode />
      <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
        <CheckCircle2 strokeWidth={1.5} className="h-3.5 w-3.5" />
        {visual.handoverDone}
      </p>
    </div>
  );
}

const STEP_VIGNETTES = [ListVignette, ClaimVignette, CodeVignette];

function HowItWorks() {
  const home = useUiStore((s) => s.dictionary.home);
  const locale = useUiStore((s) => s.locale);

  return (
    <section aria-labelledby="home-how-heading">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <SectionHeading id="home-how-heading" title={home.howHeading} lead={home.howSubtitle} />
        <Link href={ROUTES.PUBLIC.HOW_IT_WORKS} className={cn(textLinkClass, 'self-start lg:self-auto')}>
          {home.howLink}
          <ArrowRight aria-hidden="true" strokeWidth={1.5} className={ICON} />
        </Link>
      </div>

      <ol className="mt-12 grid gap-6 md:grid-cols-3">
        {home.steps.map((step, index) => {
          const Vignette = STEP_VIGNETTES[index];
          return (
            <li key={step.title} className="rounded-2xl border border-ink/8 bg-white p-2">
              <div aria-hidden="true" className="flex h-44 items-center justify-center rounded-xl bg-paper px-5">
                {Vignette ? <Vignette /> : null}
              </div>
              <div className="px-4 pb-5 pt-5">
                <span aria-hidden="true" className="font-mono text-sm tabular-nums text-ink-3">
                  {formatNumber(index + 1, locale)}
                </span>
                <h3 className="mt-2 font-display text-xl font-medium text-ink">{step.title}</h3>
                <p className="mt-2 text-[15px] leading-7 text-ink-2">{step.body}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function TrustList() {
  const home = useUiStore((s) => s.dictionary.home);

  return (
    <section
      aria-labelledby="home-trust-heading"
      className="grid gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-16"
    >
      <SectionHeading
        id="home-trust-heading"
        title={home.trustHeading}
        lead={home.trustSubtitle}
        className="lg:sticky lg:top-24 lg:self-start"
      />

      <ul className="divide-y divide-ink/8 border-y border-ink/8">
        {home.trustBadges.map((badge, index) => {
          const Icon = TRUST_ICONS[index] ?? ShieldCheck;
          return (
            <li key={badge.title} className="grid grid-cols-[18px_minmax(0,1fr)] gap-x-4 py-8">
              <Icon aria-hidden="true" strokeWidth={1.5} className="mt-1 h-[18px] w-[18px] text-ink-3" />
              <div>
                <h3 className="font-display text-lg font-medium text-ink">{badge.title}</h3>
                <p className="mt-2 text-[15px] leading-7 text-ink-2">{badge.body}</p>
                {index === CODE_BADGE_INDEX ? (
                  <div aria-hidden="true" className="mt-4">
                    <HandoverCode />
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function FinalCta() {
  const home = useUiStore((s) => s.dictionary.home);

  return (
    <section aria-labelledby="home-cta-heading" className="rounded-[20px] bg-paper px-6 py-12 sm:px-12 sm:py-16">
      <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <SectionHeading id="home-cta-heading" title={home.ctaHeading} lead={home.ctaBody} />
          <Link href={ROUTES.PUBLIC.FOOD_SAFETY} className={cn(textLinkClass, 'mt-6 font-normal text-ink-2 hover:text-ink')}>
            <ShieldCheck aria-hidden="true" strokeWidth={1.5} className={ICON} />
            {home.ctaSecondary}
          </Link>
        </div>
        <RegisterCtas className="flex shrink-0 flex-col gap-3 sm:flex-row" />
      </div>
    </section>
  );
}

/** Home page (`/`): hero, who takes part, live impact (FR-52), three-step summary, trust and CTA. */
export function HomePage({ initialStats }: { initialStats?: PublicImpactStats | null }) {
  return (
    <>
      <Hero />
      <WhoShares />
      <div className="mx-auto max-w-6xl space-y-24 px-4 py-20 sm:space-y-32 sm:px-6 sm:py-28">
        <PublicImpactBanner initialStats={initialStats} />
        <HowItWorks />
        <TrustList />
        <FinalCta />
      </div>
    </>
  );
}
