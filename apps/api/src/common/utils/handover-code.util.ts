import { HANDOVER_CODE_LENGTH } from '@shareplate/common';
import { randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

const KEY_LENGTH = 32;

/** A uniformly random 6-digit handover code (FR-34). */
export function generateHandoverCode(): string {
  return randomInt(0, 10 ** HANDOVER_CODE_LENGTH)
    .toString()
    .padStart(HANDOVER_CODE_LENGTH, '0');
}

/**
 * Salted scrypt hash stored on the claim as `scrypt$<salt>$<hash>`. Clients cannot read the
 * column (0005); the slow, salted hash is defence in depth for a 6-digit secret.
 */
export async function hashHandoverCode(code: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(code, salt, KEY_LENGTH);
  return ['scrypt', salt.toString('hex'), hash.toString('hex')].join('$');
}

/** Constant-time check of a code against `hashHandoverCode` output (used by Spec 06). */
export async function verifyHandoverCode(code: string, stored: string): Promise<boolean> {
  const [scheme, saltHex, hashHex] = stored.split('$');
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = await scryptAsync(code, Buffer.from(saltHex, 'hex'), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
