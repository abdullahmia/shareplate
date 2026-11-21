import { describe, expect, it } from 'vitest';
import { PLACEHOLDER_PATTERN } from '@/lib/utils/i18n.utils';
import bn from './bn.json';
import en from './en.json';

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

/** Every leaf path, with array items as `[index]`: `faq.items[0].question`. */
function leafPaths(value: Json, prefix = ''): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => leafPaths(item, `${prefix}[${index}]`));
  }
  if (value !== null && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, child]) =>
      leafPaths(child, prefix ? `${prefix}.${key}` : key),
    );
  }
  return [prefix];
}

function valueAt(root: Json, path: string): Json | undefined {
  return path
    .split(/\.|(?=\[)/)
    .reduce<Json | undefined>((node, segment) => {
      if (node === undefined || node === null || typeof node !== 'object') return undefined;
      const index = /^\[(\d+)\]$/.exec(segment);
      return index ? (node as Json[])[Number(index[1])] : (node as Record<string, Json>)[segment];
    }, root);
}

const placeholders = (text: string) => [...text.matchAll(PLACEHOLDER_PATTERN)].map((m) => m[1]).sort();

const BENGALI_SCRIPT = /[ঀ-৿]/;

/** Values that are the same in every language (codes, not prose). */
const LANGUAGE_NEUTRAL = /^faq\.items\[\d+\]\.category$|^common\.switchLanguage$/;

describe('Translation dictionaries (NFR-21, UI-5)', () => {
  const enPaths = leafPaths(en as Json);
  const bnPaths = leafPaths(bn as Json);

  it('have identical nested key structures, including array lengths', () => {
    expect(bnPaths.filter((path) => !enPaths.includes(path))).toEqual([]);
    expect(enPaths.filter((path) => !bnPaths.includes(path))).toEqual([]);
  });

  it('have no empty strings', () => {
    const empty = [...enPaths.map((p) => ['en', p] as const), ...bnPaths.map((p) => ['bn', p] as const)].filter(
      ([lang, path]) => {
        const value = valueAt((lang === 'en' ? en : bn) as Json, path);
        return typeof value !== 'string' || value.trim() === '';
      },
    );
    expect(empty).toEqual([]);
  });

  it('use the same placeholders in both languages', () => {
    const mismatched = enPaths.filter((path) => {
      const enValue = valueAt(en as Json, path) as string;
      const bnValue = valueAt(bn as Json, path) as string;
      return placeholders(enValue).join() !== placeholders(bnValue).join();
    });
    expect(mismatched).toEqual([]);
  });

  it('keep language-neutral codes identical', () => {
    const differing = enPaths
      .filter((path) => LANGUAGE_NEUTRAL.test(path) && path.startsWith('faq'))
      .filter((path) => valueAt(en as Json, path) !== valueAt(bn as Json, path));
    expect(differing).toEqual([]);
  });

  it('translate the Bangla prose instead of copying the English', () => {
    const untranslated = bnPaths.filter((path) => {
      if (LANGUAGE_NEUTRAL.test(path)) return false;
      return !BENGALI_SCRIPT.test(valueAt(bn as Json, path) as string);
    });
    expect(untranslated).toEqual([]);
  });

  it('give every FAQ item a known category', () => {
    const categories = Object.keys(en.faq.categories);
    for (const item of [...en.faq.items, ...bn.faq.items]) {
      expect(categories).toContain(item.category);
    }
  });
});
