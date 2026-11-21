'use client';

import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  CookingPot,
  HandHeart,
  KeyRound,
  Lock,
  MapPin,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { Reveal } from '@/lib/components/common/reveal.component';
import { PublicImpactBanner } from '@/lib/components/impact/public-impact-banner.component';
import { REGISTER_AS } from '@/lib/constants/public-pages.constants';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useUiStore } from '@/lib/stores/ui.store';
import type { PublicImpactStats } from '@/lib/types/impact.types';
import { cn } from '@/lib/utils/cn.utils';
import { interpolate } from '@/lib/utils/i18n.utils';
import { formatNumber } from '@/lib/utils/number.utils';

const TRUST_ICONS = [ShieldCheck, ClipboardCheck, Lock, KeyRound];
const STEP_ICONS = [ClipboardList, HandHeart, KeyRound];
/** Bento layout of the four trust tiles on large screens: wide, narrow, narrow, wide. */
const TRUST_SPANS = ['lg:col-span-4', 'lg:col-span-2', 'lg:col-span-2', 'lg:col-span-4'];
const SAMPLE_CODE = [4, 8, 2, 9];

export const primaryCtaClass =
  'group inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-emerald-700 px-6 py-3 text-base font-semibold text-white shadow-lg shadow-emerald-700/25 transition duration-200 hover:-translate-y-0.5 hover:bg-emerald-800 hover:shadow-xl hover:shadow-emerald-700/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2';
export const secondaryCtaClass =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-slate-300 bg-white/80 px-6 py-3 text-base font-semibold text-slate-800 backdrop-blur transition duration-200 hover:-translate-y-0.5 hover:border-slate-400 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2';

/** The dual "donate / register as recipient" calls to action (FR-58). */
export function RegisterCtas({ className }: { className?: string }) {
  const home = useUiStore((s) => s.dictionary.home);
  return (
    <div className={className ?? 'flex flex-col justify-center gap-3 sm:flex-row'}>
      <Link href={REGISTER_AS.donor} className={primaryCtaClass}>
        {home.donateCta}
        <ArrowRight aria-hidden="true" className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
      </Link>
      <Link href={REGISTER_AS.recipient} className={secondaryCtaClass}>
        {home.recipientCta}
      </Link>
    </div>
  );
}

/** Small uppercase pill above a section heading. */
function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        'inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-800',
        className,
      )}
    >
      <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
      {children}
    </p>
  );
}

/** Wraps the first occurrence of `highlight` in `text` with a gradient accent. */
function HighlightedTitle({ text, highlight }: { text: string; highlight: string }) {
  const start = highlight ? text.indexOf(highlight) : -1;
  if (start < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, start)}
      <span className="animate-shimmer bg-gradient-to-r from-emerald-600 via-teal-500 to-lime-500 bg-[length:200%_auto] bg-clip-text text-transparent">
        {highlight}
      </span>
      {text.slice(start + highlight.length)}
    </>
  );
}

/** Code digits in boxes, numerals in the active language. */
function CodeDigits({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const locale = useUiStore((s) => s.locale);
  return (
    <div className="flex gap-1.5">
      {SAMPLE_CODE.map((digit, index) => (
        <span
          key={index}
          className={cn(
            'flex items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 font-display font-bold text-emerald-800',
            size === 'sm' ? 'h-9 w-8 text-base' : 'h-12 w-11 text-xl',
          )}
        >
          {formatNumber(digit, locale)}
        </span>
      ))}
    </div>
  );
}

/**
 * Decorative product preview in the hero: a listing, an accepted claim and a completed
 * handover floating over a stylised map. Hidden from assistive tech; the copy beside it says it all.
 */
function HeroVisual() {
  const locale = useUiStore((s) => s.locale);
  const visual = useUiStore((s) => s.dictionary.home.heroVisual);

  return (
    <div aria-hidden="true" className="relative mx-auto h-[26rem] w-full max-w-md select-none sm:h-[30rem] lg:max-w-none">
      {/* Map-like backdrop */}
      <div className="absolute inset-x-4 inset-y-8 rotate-3 overflow-hidden rounded-[2rem] bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-800 shadow-2xl shadow-emerald-900/30 sm:inset-x-8">
        <div className="bg-grid-light absolute inset-0" />
        <svg className="absolute inset-0 h-full w-full text-white/15" viewBox="0 0 400 400" fill="none" preserveAspectRatio="none">
          <path d="M-20 120 C 80 80, 160 200, 260 150 S 380 60, 440 120" stroke="currentColor" strokeWidth="10" />
          <path d="M-20 300 C 90 260, 200 340, 300 280 S 400 240, 440 260" stroke="currentColor" strokeWidth="6" />
          <path d="M140 -20 C 160 100, 120 220, 180 420" stroke="currentColor" strokeWidth="6" />
        </svg>
        {[
          ['left-[22%] top-[30%]', '0s'],
          ['left-[68%] top-[22%]', '0.6s'],
          ['left-[56%] top-[66%]', '1.2s'],
          ['left-[30%] top-[74%]', '1.8s'],
        ].map(([position, delay]) => (
          <span key={position} className={cn('absolute flex h-3 w-3', position)}>
            <span className="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-lime-300" style={{ animationDelay: delay }} />
            <span className="relative inline-flex h-3 w-3 rounded-full border-2 border-white bg-lime-300" />
          </span>
        ))}
      </div>

      {/* Listing card */}
      <div className="animate-float absolute left-0 top-14 z-10 w-[78%] max-w-[18rem] sm:top-16">
        <div className="animate-pop-in overflow-hidden rounded-2xl bg-white shadow-2xl shadow-slate-900/15 ring-1 ring-slate-900/5 [animation-delay:350ms]">
          <div className="relative flex h-24 items-center justify-center bg-gradient-to-br from-amber-300 via-orange-400 to-rose-400">
            <CookingPot className="h-11 w-11 text-white drop-shadow" />
            <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-semibold text-orange-700">
              {visual.listingTag}
            </span>
          </div>
          <div className="space-y-2 p-4">
            <p className="font-display text-base font-bold text-slate-900">{visual.listingTitle}</p>
            <p className="flex items-center gap-1.5 text-xs text-slate-600">
              <MapPin className="h-3.5 w-3.5 text-slate-400" />
              {visual.listingMeta}
            </p>
            <p className="flex items-center gap-1.5 text-xs text-slate-600">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              {visual.pickupWindow}
            </p>
            <p className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              {visual.safetyChecked}
            </p>
          </div>
        </div>
      </div>

      {/* Claim notification */}
      <div className="animate-float-delayed absolute right-0 top-0 z-20 w-[70%] max-w-[16rem]">
        <div className="animate-pop-in flex items-center gap-3 rounded-2xl bg-white/95 p-3 shadow-xl shadow-slate-900/10 ring-1 ring-slate-900/5 backdrop-blur [animation-delay:650ms]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-500 text-white">
            <HandHeart className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900">{visual.claimTitle}</p>
            <p className="truncate text-xs text-slate-600">{visual.claimBody}</p>
          </div>
        </div>
      </div>

      {/* Handover code */}
      <div className="animate-float-slow absolute bottom-0 right-0 z-20 w-[72%] max-w-[16rem]">
        <div className="animate-pop-in space-y-3 rounded-2xl bg-white p-4 shadow-2xl shadow-slate-900/15 ring-1 ring-slate-900/5 [animation-delay:950ms]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{visual.codeLabel}</p>
          <CodeDigits size="sm" />
          <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              {visual.handoverDone}
            </span>
            <span className="text-[11px] font-medium text-slate-500">{interpolate(visual.mealsCounted, { meals: 25 }, locale)}</span>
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
    <section className="relative isolate overflow-hidden bg-gradient-to-b from-emerald-50/80 via-white to-white">
      <div aria-hidden="true" className="bg-grid absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_70%_60%_at_50%_0%,black,transparent)]" />
      <div aria-hidden="true" className="animate-aurora absolute -left-32 -top-40 -z-10 h-[28rem] w-[28rem] rounded-full bg-emerald-300/40 blur-3xl" />
      <div
        aria-hidden="true"
        className="animate-aurora absolute -right-24 top-10 -z-10 h-[26rem] w-[26rem] rounded-full bg-lime-200/50 blur-3xl [animation-delay:-7s]"
      />
      <div
        aria-hidden="true"
        className="animate-aurora absolute bottom-0 left-1/3 -z-10 h-72 w-72 rounded-full bg-teal-200/40 blur-3xl [animation-delay:-12s]"
      />

      <div className="mx-auto grid max-w-6xl items-center gap-14 px-4 pb-20 pt-12 sm:px-6 sm:pt-20 lg:grid-cols-[1.1fr_1fr] lg:gap-10 lg:pb-28 lg:pt-24">
        <div className="text-center lg:text-left">
          <p className="animate-pop-in inline-flex items-center gap-2 rounded-full border border-emerald-200/80 bg-white/70 px-3.5 py-1.5 text-xs font-semibold text-emerald-800 shadow-sm backdrop-blur sm:text-sm">
            <span aria-hidden="true" className="relative flex h-2 w-2">
              <span className="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-emerald-500" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            {home.heroEyebrow}
          </p>
          <h1
            className={cn(
              'animate-pop-in mt-6 font-display text-4xl font-extrabold tracking-tight text-slate-900 [animation-delay:100ms] sm:text-5xl lg:text-6xl',
              locale === 'bn' ? 'leading-[1.3]' : 'leading-[1.05]',
            )}
          >
            <HighlightedTitle text={home.heroTitle} highlight={home.heroHighlight} />
          </h1>
          <p className="animate-pop-in mx-auto mt-6 max-w-xl text-base leading-relaxed text-slate-600 [animation-delay:200ms] sm:text-lg lg:mx-0">
            {home.heroSubtitle}
          </p>
          <RegisterCtas className="animate-pop-in mt-8 flex flex-col justify-center gap-3 [animation-delay:300ms] sm:flex-row lg:justify-start" />
          <ul className="animate-pop-in mt-8 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-slate-600 [animation-delay:400ms] lg:justify-start">
            {home.heroPoints.map((point) => (
              <li key={point} className="inline-flex items-center gap-1.5">
                <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-emerald-600" />
                {point}
              </li>
            ))}
          </ul>
        </div>

        <HeroVisual />
      </div>
    </section>
  );
}

/** Endless ribbon of who takes part; pauses on hover, static for reduced motion. */
function PartnerMarquee() {
  const home = useUiStore((s) => s.dictionary.home);
  const headingId = React.useId();

  const list = (hidden: boolean) => (
    <ul
      aria-hidden={hidden || undefined}
      className={cn(
        'flex shrink-0 gap-3 pr-3 motion-reduce:shrink motion-reduce:flex-wrap motion-reduce:justify-center motion-reduce:px-4',
        hidden && 'motion-reduce:hidden',
      )}
    >
      {home.marqueeItems.map((item) => (
        <li
          key={item}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm"
        >
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-emerald-500 to-lime-400" />
          {item}
        </li>
      ))}
    </ul>
  );

  return (
    <section aria-labelledby={headingId} className="border-y border-slate-200/70 bg-slate-50/60 py-8">
      <h2 id={headingId} className="px-4 text-center text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
        {home.marqueeLabel}
      </h2>
      <div className="relative mt-5 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)] motion-reduce:[mask-image:none]">
        <div className="animate-marquee flex w-max hover:[animation-play-state:paused] motion-reduce:w-auto motion-reduce:animate-none">
          {list(false)}
          {list(true)}
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  const home = useUiStore((s) => s.dictionary.home);
  const locale = useUiStore((s) => s.locale);

  return (
    <section aria-labelledby="home-how-heading" className="space-y-12">
      <Reveal className="mx-auto max-w-2xl text-center">
        <Eyebrow>{home.howEyebrow}</Eyebrow>
        <h2 id="home-how-heading" className="mt-4 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          {home.howHeading}
        </h2>
        <p className="mt-3 text-slate-600 sm:text-lg">{home.howSubtitle}</p>
      </Reveal>

      <div className="relative">
        <div
          aria-hidden="true"
          className="absolute left-[16%] right-[16%] top-12 hidden h-px bg-gradient-to-r from-transparent via-emerald-300 to-transparent md:block"
        />
        <ol className="relative grid gap-5 md:grid-cols-3">
          {home.steps.map((step, index) => {
            const Icon = STEP_ICONS[index] ?? ClipboardList;
            return (
              <Reveal
                as="li"
                key={step.title}
                delay={index * 120}
                className="group relative overflow-hidden rounded-3xl border border-slate-200 bg-white p-7 shadow-sm transition duration-300 hover:-translate-y-1 hover:border-emerald-200 hover:shadow-xl hover:shadow-emerald-900/5"
              >
                <div className="flex items-start justify-between">
                  <span
                    aria-hidden="true"
                    className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-600/25 transition duration-300 group-hover:rotate-6 group-hover:scale-110"
                  >
                    <Icon className="h-6 w-6" />
                  </span>
                  <span
                    aria-hidden="true"
                    className="font-display text-6xl font-extrabold leading-none text-slate-100 transition-colors duration-300 group-hover:text-emerald-100"
                  >
                    {formatNumber(index + 1, locale)}
                  </span>
                </div>
                <h3 className="mt-6 font-display text-xl font-bold text-slate-900">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{step.body}</p>
              </Reveal>
            );
          })}
        </ol>
      </div>

      <Reveal className="text-center">
        <Link
          href={ROUTES.PUBLIC.HOW_IT_WORKS}
          className="group inline-flex items-center gap-1.5 rounded-full px-4 py-2 font-semibold text-emerald-800 transition hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
        >
          {home.howLink}
          <ArrowRight aria-hidden="true" className="h-4 w-4 transition-transform group-hover:translate-x-1" />
        </Link>
      </Reveal>
    </section>
  );
}

/** Abstract list of verified organizations for the first trust tile. */
function VerifiedRows() {
  return (
    <div aria-hidden="true" className="mt-6 space-y-2.5">
      {['w-32', 'w-24', 'w-28'].map((width, index) => (
        <div
          key={width}
          className="flex items-center gap-3 rounded-xl border border-white/60 bg-white/70 px-3 py-2.5 shadow-sm backdrop-blur transition duration-300 group-hover:translate-x-1"
          style={{ transitionDelay: `${index * 60}ms` }}
        >
          <span className="h-8 w-8 rounded-full bg-gradient-to-br from-emerald-200 to-teal-300" />
          <span className="flex-1 space-y-1.5">
            <span className={cn('block h-2 rounded-full bg-slate-300', width)} />
            <span className="block h-2 w-16 rounded-full bg-slate-200" />
          </span>
          <BadgeCheck className="h-5 w-5 text-emerald-600" />
        </div>
      ))}
    </div>
  );
}

function TrustBento() {
  const home = useUiStore((s) => s.dictionary.home);

  return (
    <section aria-labelledby="home-trust-heading" className="space-y-12">
      <Reveal className="mx-auto max-w-2xl text-center">
        <Eyebrow>{home.trustEyebrow}</Eyebrow>
        <h2 id="home-trust-heading" className="mt-4 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          {home.trustHeading}
        </h2>
        <p className="mt-3 text-slate-600 sm:text-lg">{home.trustSubtitle}</p>
      </Reveal>

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        {home.trustBadges.map((badge, index) => {
          const Icon = TRUST_ICONS[index] ?? ShieldCheck;
          const wide = index === 0 || index === 3;
          return (
            <Reveal
              as="li"
              key={badge.title}
              delay={(index % 2) * 120}
              className={cn(
                'group relative overflow-hidden rounded-3xl border p-7 transition duration-300 hover:-translate-y-1 hover:shadow-xl',
                TRUST_SPANS[index],
                wide
                  ? 'border-emerald-100 bg-gradient-to-br from-emerald-50 via-white to-lime-50 hover:shadow-emerald-900/5'
                  : 'border-slate-200 bg-white hover:shadow-slate-900/5',
              )}
            >
              <div
                aria-hidden="true"
                className="absolute -right-16 -top-16 h-40 w-40 rounded-full bg-emerald-200/0 blur-3xl transition duration-500 group-hover:bg-emerald-200/60"
              />
              <div className={cn('relative', wide && 'lg:grid lg:grid-cols-2 lg:items-center lg:gap-8')}>
                <div>
                  <span
                    aria-hidden="true"
                    className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 ring-1 ring-inset ring-emerald-200 transition duration-300 group-hover:bg-emerald-600 group-hover:text-white"
                  >
                    <Icon className="h-6 w-6" />
                  </span>
                  <h3 className="mt-5 font-display text-lg font-bold text-slate-900">{badge.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{badge.body}</p>
                </div>
                {index === 0 ? <VerifiedRows /> : null}
                {index === 3 ? (
                  <div aria-hidden="true" className="mt-6 flex justify-start lg:mt-0 lg:justify-center">
                    <div className="rounded-2xl border border-white/70 bg-white/80 p-4 shadow-sm backdrop-blur transition duration-300 group-hover:scale-105">
                      <CodeDigits />
                    </div>
                  </div>
                ) : null}
              </div>
            </Reveal>
          );
        })}
      </ul>
    </section>
  );
}

function FinalCta() {
  const home = useUiStore((s) => s.dictionary.home);

  return (
    <Reveal
      as="section"
      aria-labelledby="home-cta-heading"
      className="relative isolate overflow-hidden rounded-[2rem] bg-slate-950 px-6 py-16 text-center text-white sm:px-12 sm:py-20"
    >
      <div aria-hidden="true" className="bg-grid-light absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
      <div aria-hidden="true" className="animate-aurora absolute -left-20 -top-24 -z-10 h-80 w-80 rounded-full bg-emerald-500/35 blur-3xl" />
      <div
        aria-hidden="true"
        className="animate-aurora absolute -bottom-28 -right-10 -z-10 h-80 w-80 rounded-full bg-lime-400/20 blur-3xl [animation-delay:-8s]"
      />

      <Eyebrow className="border-white/15 bg-white/10 text-emerald-200">{home.ctaEyebrow}</Eyebrow>
      <h2 id="home-cta-heading" className="mx-auto mt-5 max-w-2xl font-display text-3xl font-bold tracking-tight sm:text-5xl">
        {home.ctaHeading}
      </h2>
      <p className="mx-auto mt-4 max-w-xl text-slate-300 sm:text-lg">{home.ctaBody}</p>
      <RegisterCtas className="mt-8 flex flex-col justify-center gap-3 sm:flex-row" />
      <p className="mt-8">
        <Link
          href={ROUTES.PUBLIC.FOOD_SAFETY}
          className="inline-flex items-center gap-1.5 rounded text-sm font-medium text-emerald-200 underline-offset-4 hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <ShieldCheck aria-hidden="true" className="h-4 w-4" />
          {home.ctaSecondary}
        </Link>
      </p>
    </Reveal>
  );
}

/** Home page (`/`): hero, partner ribbon, live impact (FR-52), three-step summary, trust and CTA. */
export function HomePage({ initialStats }: { initialStats?: PublicImpactStats | null }) {
  return (
    <>
      <Hero />
      <PartnerMarquee />
      <div className="mx-auto max-w-6xl space-y-24 px-4 py-20 sm:space-y-32 sm:px-6 sm:py-28">
        <Reveal>
          <PublicImpactBanner initialStats={initialStats} />
        </Reveal>
        <HowItWorks />
        <TrustBento />
        <FinalCta />
      </div>
    </>
  );
}
