import { KeyRound } from 'lucide-react';
import * as React from 'react';

/**
 * The Recipient's one-time handover code (FR-34, Sec 6.2), shown large as keycaps so the
 * collector can hold the screen up to the Donor at pickup.
 */
export function HandoverCodeCard({ code }: { code: string }) {
  return (
    <section
      aria-labelledby="handover-code-title"
      className="space-y-4 rounded-xl border border-stone-900/8 bg-white p-6 text-center shadow-[0_1px_2px_rgb(0_0_0/0.04)]"
    >
      <h2 id="handover-code-title" className="flex items-center justify-center gap-2 text-sm font-medium text-stone-600">
        <KeyRound strokeWidth={1.5} className="h-4 w-4" aria-hidden="true" />
        Handover code
      </h2>
      <p aria-label={`Handover code ${code.split('').join(' ')}`} className="flex justify-center gap-2">
        {code.split('').map((digit, index) => (
          <span
            key={index}
            className="flex h-16 w-12 items-center justify-center rounded-lg border border-stone-900/12 bg-white font-mono text-3xl font-medium tabular-nums text-stone-900 shadow-[inset_0_-3px_0_rgb(28_25_23/0.08)] sm:h-[72px] sm:w-14 sm:text-4xl"
          >
            {digit}
          </span>
        ))}
      </p>
      <div className="space-y-1">
        <p className="text-sm text-stone-900">Show this code to the Donor when collecting the food.</p>
        <p className="text-xs text-stone-500">It works once. Do not share it before the food is in your hands.</p>
      </div>
    </section>
  );
}
