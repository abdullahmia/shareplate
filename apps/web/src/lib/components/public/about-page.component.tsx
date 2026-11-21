'use client';

import { HandHeart, Building2, Users } from 'lucide-react';
import * as React from 'react';
import { useUiStore } from '@/lib/stores/ui.store';
import { RegisterCtas } from './home-page.component';
import { PublicPageIntro } from './public-page-intro.component';

const AUDIENCE_ICONS = [HandHeart, Building2, Users];

/** About Shareplat (`/about`): mission, the waste-vs-hunger problem and who we serve (FR-58). */
export function AboutPage() {
  const about = useUiStore((s) => s.dictionary.about);

  return (
    <div className="mx-auto max-w-4xl space-y-12 px-4 py-10 sm:px-6 sm:py-14">
      <PublicPageIntro title={about.title} lead={about.lead} />

      <section aria-labelledby="about-mission" className="rounded-[20px] bg-paper p-6 sm:p-10">
        <h2 id="about-mission" className="text-sm font-medium text-stone-600">
          {about.missionHeading}
        </h2>
        <p className="mt-3 font-display text-2xl font-medium leading-snug text-stone-900 sm:text-[28px]">{about.mission}</p>
      </section>

      <section aria-labelledby="about-problem" className="space-y-3">
        <h2 id="about-problem" className="font-display text-2xl font-medium text-stone-900 sm:text-[28px]">
          {about.problemHeading}
        </h2>
        {about.problem.map((paragraph) => (
          <p key={paragraph} className="max-w-2xl text-base leading-7 text-stone-700">
            {paragraph}
          </p>
        ))}
      </section>

      <section aria-labelledby="about-serves" className="space-y-5">
        <h2 id="about-serves" className="font-display text-2xl font-medium text-stone-900 sm:text-[28px]">
          {about.servesHeading}
        </h2>
        <ul className="grid gap-4 md:grid-cols-3">
          {about.audiences.map((audience, index) => {
            const Icon = AUDIENCE_ICONS[index] ?? Users;
            return (
              <li key={audience.title} className="rounded-xl border border-stone-900/8 bg-white p-6">
                <Icon aria-hidden="true" strokeWidth={1.5} className="h-5 w-5 text-stone-500" />
                <h3 className="mt-4 text-base font-medium text-stone-900">{audience.title}</h3>
                <p className="mt-2 text-sm leading-6 text-stone-600">{audience.body}</p>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="about-principles" className="space-y-5">
        <h2 id="about-principles" className="font-display text-2xl font-medium text-stone-900 sm:text-[28px]">
          {about.principlesHeading}
        </h2>
        <dl className="grid gap-x-8 gap-y-8 sm:grid-cols-2">
          {about.principles.map((principle) => (
            <div key={principle.title} className="border-t border-stone-900/12 pt-5">
              <dt className="font-medium text-stone-900">{principle.title}</dt>
              <dd className="mt-2 text-sm leading-6 text-stone-600">{principle.body}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="about-cta" className="flex flex-col gap-6 rounded-[20px] bg-paper p-6 sm:p-10 lg:flex-row lg:items-center lg:justify-between">
        <h2 id="about-cta" className="font-display text-2xl font-medium text-stone-900 sm:text-[28px]">
          {about.ctaHeading}
        </h2>
        <RegisterCtas className="flex flex-col gap-3 sm:flex-row" />
      </section>
    </div>
  );
}
