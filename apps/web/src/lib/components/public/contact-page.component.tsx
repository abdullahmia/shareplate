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
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
          <ContactForm />
        </div>

        <div className="space-y-6">
          <section aria-labelledby="contact-support" className="rounded-2xl bg-emerald-50 p-6">
            <h2 id="contact-support" className="flex items-center gap-2 text-lg font-semibold text-slate-900">
              <Mail aria-hidden="true" className="h-5 w-5 text-emerald-700" />
              {contact.supportHeading}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">{contact.supportBody}</p>
            <a
              href={`mailto:${envConfig.supportEmail}`}
              className="mt-3 inline-block break-all rounded font-semibold text-emerald-800 underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
            >
              {envConfig.supportEmail}
            </a>
          </section>

          <section aria-labelledby="contact-emergency" className="rounded-2xl border border-red-200 bg-red-50 p-6">
            <h2 id="contact-emergency" className="flex items-center gap-2 text-lg font-semibold text-red-900">
              <Siren aria-hidden="true" className="h-5 w-5" />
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
