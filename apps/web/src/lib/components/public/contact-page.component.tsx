'use client';

import { Mail, Siren } from 'lucide-react';
import * as React from 'react';
import { envConfig } from '@/lib/config/env.config';
import { useUiStore } from '@/lib/stores/ui.store';
import { ContactForm } from './contact-form.component';
import { PublicPageIntro } from './public-page-intro.component';

/** Contact Us (`/contact`): the contact form, support email and food-safety emergency steps (FR-58). */
export function ContactPage() {
  const contact = useUiStore((s) => s.dictionary.contact);

  return (
    <div className="mx-auto max-w-5xl space-y-10 px-4 py-10 sm:px-6 sm:py-14">
      <PublicPageIntro title={contact.title} lead={contact.lead} />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="rounded-xl border border-stone-900/8 bg-white p-5 sm:p-8">
          <ContactForm />
        </div>

        <div className="space-y-6">
          <section aria-labelledby="contact-support" className="rounded-xl bg-paper p-6">
            <h2 id="contact-support" className="flex items-center gap-2 text-base font-medium text-stone-900">
              <Mail aria-hidden="true" strokeWidth={1.5} className="h-[18px] w-[18px] text-stone-500" />
              {contact.supportHeading}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-stone-700">{contact.supportBody}</p>
            <a
              href={`mailto:${envConfig.supportEmail}`}
              className="mt-3 inline-block break-all rounded-sm font-medium text-stone-900 underline decoration-stone-900/25 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
            >
              {envConfig.supportEmail}
            </a>
          </section>

          <section aria-labelledby="contact-emergency" className="rounded-xl border border-red-700/15 bg-red-50 p-6">
            <h2 id="contact-emergency" className="flex items-center gap-2 text-base font-medium text-red-900">
              <Siren aria-hidden="true" strokeWidth={1.5} className="h-[18px] w-[18px]" />
              {contact.emergencyHeading}
            </h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-red-950">
              {contact.emergencySteps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
