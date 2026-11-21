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

      <section aria-labelledby="about-mission" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 sm:p-8">
        <h2 id="about-mission" className="text-xl font-bold text-emerald-900">
          {about.missionHeading}
        </h2>
        <p className="mt-2 text-lg leading-relaxed text-slate-800">{about.mission}</p>
      </section>

      <section aria-labelledby="about-problem" className="space-y-3">
        <h2 id="about-problem" className="text-2xl font-bold tracking-tight text-slate-900">
          {about.problemHeading}
        </h2>
        {about.problem.map((paragraph) => (
          <p key={paragraph} className="leading-relaxed text-slate-700">
            {paragraph}
          </p>
        ))}
      </section>

      <section aria-labelledby="about-serves" className="space-y-5">
        <h2 id="about-serves" className="text-2xl font-bold tracking-tight text-slate-900">
          {about.servesHeading}
        </h2>
        <ul className="grid gap-4 md:grid-cols-3">
          {about.audiences.map((audience, index) => {
            const Icon = AUDIENCE_ICONS[index] ?? Users;
            return (
              <li key={audience.title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <Icon aria-hidden="true" className="h-7 w-7 text-emerald-700" />
                <h3 className="mt-3 text-lg font-semibold text-slate-900">{audience.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-700">{audience.body}</p>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="about-principles" className="space-y-5">
        <h2 id="about-principles" className="text-2xl font-bold tracking-tight text-slate-900">
          {about.principlesHeading}
        </h2>
        <dl className="grid gap-4 sm:grid-cols-2">
          {about.principles.map((principle) => (
            <div key={principle.title} className="rounded-xl bg-slate-100 p-5">
              <dt className="font-semibold text-slate-900">{principle.title}</dt>
              <dd className="mt-1 text-sm leading-relaxed text-slate-700">{principle.body}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="about-cta" className="space-y-4 border-t border-slate-200 pt-10 text-center">
        <h2 id="about-cta" className="text-2xl font-bold tracking-tight text-slate-900">
          {about.ctaHeading}
        </h2>
        <RegisterCtas />
      </section>
    </div>
  );
}
