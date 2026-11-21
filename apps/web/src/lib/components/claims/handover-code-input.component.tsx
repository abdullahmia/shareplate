'use client';

import { HANDOVER_CODE_LENGTH } from '@shareplate/common';
import * as React from 'react';
import { cn } from '@/lib/utils/cn.utils';

export interface HandoverCodeInputProps {
  /** Digits entered so far; a space marks an empty box. */
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  invalid?: boolean;
}

/**
 * Six one-digit boxes for the handover code (FR-34): typing moves to the next box, Backspace
 * goes back, and pasting or autofilling the whole code fills every box.
 */
export function HandoverCodeInput({ value, onChange, disabled, invalid }: HandoverCodeInputProps) {
  const refs = React.useRef<(HTMLInputElement | null)[]>([]);
  // Empty boxes are kept as spaces so later digits never shift position
  const digits = Array.from({ length: HANDOVER_CODE_LENGTH }, (_, i) =>
    value[i] && value[i] !== ' ' ? value[i]! : '',
  );
  const emit = (next: string[]) => onChange(next.map((d) => d || ' ').join('').trimEnd());

  const fillFrom = (index: number, typed: string) => {
    const incoming = typed.replace(/\D/g, '');
    if (!incoming) return;
    const next = [...digits];
    for (let i = 0; i < incoming.length && index + i < HANDOVER_CODE_LENGTH; i++) {
      next[index + i] = incoming[i]!;
    }
    emit(next);
    refs.current[Math.min(index + incoming.length, HANDOVER_CODE_LENGTH - 1)]?.focus();
  };

  const handleChange = (index: number, raw: string) => {
    if (raw === '') {
      emit(digits.map((d, i) => (i === index ? '' : d)));
      return;
    }
    // Typing over a filled box gives two characters; keep the new one
    const current = digits[index];
    if (raw.length === 2 && current) {
      fillFrom(index, raw[0] === current ? raw[1]! : raw[0]!);
      return;
    }
    fillFrom(index, raw);
  };

  const handleKeyDown = (index: number, event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace') {
      event.preventDefault();
      const next = [...digits];
      if (next[index]) {
        next[index] = '';
      } else if (index > 0) {
        next[index - 1] = '';
        refs.current[index - 1]?.focus();
      }
      emit(next);
    } else if (event.key === 'ArrowLeft' && index > 0) {
      refs.current[index - 1]?.focus();
    } else if (event.key === 'ArrowRight' && index < HANDOVER_CODE_LENGTH - 1) {
      refs.current[index + 1]?.focus();
    }
  };

  return (
    <div role="group" aria-label="Handover code" className="flex justify-center gap-2">
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            refs.current[index] = el;
          }}
          aria-label={`Digit ${index + 1}`}
          aria-invalid={invalid || undefined}
          inputMode="numeric"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          pattern="[0-9]*"
          disabled={disabled}
          value={digit}
          onChange={(e) => handleChange(index, e.target.value)}
          onPaste={(e) => {
            e.preventDefault();
            fillFrom(index, e.clipboardData.getData('text'));
          }}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onFocus={(e) => e.target.select()}
          className={cn(
            'h-12 w-10 rounded-lg border bg-white text-center font-mono text-xl font-medium tabular-nums text-stone-900 shadow-[inset_0_-2px_0_rgb(28_25_23/0.06)] transition-colors duration-150 ease-calm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 disabled:opacity-50 sm:h-14 sm:w-12',
            invalid ? 'border-red-400' : 'border-stone-300',
          )}
        />
      ))}
    </div>
  );
}
