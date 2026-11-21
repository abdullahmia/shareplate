import * as React from 'react';
import type { AuditLogEntry } from '@/lib/types/admin.types';

/** "pickup_window_end" / "mealsPerUnit" → "Pickup window end" / "Meals per unit". */
export function humanizeKey(key: string): string {
  const words = key
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.length === 0 ? '—' : value.map((v) => formatValue(v)).join(', ');
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

const HIDDEN_KEYS = new Set(['before', 'after', 'type', 'label']);

/**
 * An audit entry's details (FR-56): changed fields side by side, then any other recorded
 * facts, such as how many claims a suspension cancelled.
 */
export function AuditDiff({ metadata }: { metadata: AuditLogEntry['metadata'] }) {
  const before = metadata.before ?? {};
  const after = metadata.after ?? {};
  const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  const facts = Object.entries(metadata).filter(([key]) => !HIDDEN_KEYS.has(key));

  if (fields.length === 0 && facts.length === 0) {
    return <p className="text-sm text-slate-500">No further details were recorded.</p>;
  }

  return (
    <div className="space-y-3">
      {fields.length > 0 && (
        <table className="w-full text-left text-sm" aria-label="Changes">
          <thead>
            <tr className="text-xs text-slate-500">
              <th scope="col" className="py-1 pr-3 font-medium">
                Field
              </th>
              <th scope="col" className="py-1 pr-3 font-medium">
                Before
              </th>
              <th scope="col" className="py-1 font-medium">
                After
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {fields.map((field) => (
              <tr key={field}>
                <th scope="row" className="py-1.5 pr-3 font-medium text-slate-700">
                  {humanizeKey(field)}
                </th>
                <td className="break-all py-1.5 pr-3 text-slate-500 line-through decoration-slate-300">
                  {formatValue(before[field])}
                </td>
                <td className="break-all py-1.5 text-slate-900">{formatValue(after[field])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {facts.length > 0 && (
        <dl className="grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          {facts.map(([key, value]) => (
            <div key={key} className="flex gap-2">
              <dt className="text-slate-500">{humanizeKey(key)}:</dt>
              <dd className="break-all text-slate-900">{formatValue(value)}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
