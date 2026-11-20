import { KeyRound } from 'lucide-react';
import * as React from 'react';

/**
 * The Recipient's one-time handover code (FR-34, Sec 6.2), shown large so the collector can
 * hold the screen up to the Donor at pickup.
 */
export function HandoverCodeCard({ code }: { code: string }) {
  return (
    <section
      aria-labelledby="handover-code-title"
      className="space-y-3 rounded-xl border-2 border-emerald-300 bg-emerald-50 p-5 text-center"
    >
      <h2 id="handover-code-title" className="flex items-center justify-center gap-2 text-base font-semibold text-emerald-900">
        <KeyRound className="h-4 w-4" aria-hidden="true" />
        Handover code
      </h2>
      <p
        aria-label={`Handover code ${code.split('').join(' ')}`}
        className="font-mono text-4xl font-bold tracking-[0.4em] text-slate-900 sm:text-5xl"
      >
        {code}
      </p>
      <p className="text-sm text-emerald-900">Show this code to the Donor when collecting the food.</p>
      <p className="text-xs text-emerald-800">It works once. Do not share it before the food is in your hands.</p>
    </section>
  );
}
