const UNIQUE_VIOLATION = '23505';

/**
 * True when a query failed on a unique constraint. Drizzle wraps driver errors in
 * `DrizzleQueryError`, so the Postgres error code may sit on `cause`.
 */
export function isUniqueViolation(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  const causeCode = (error as { cause?: { code?: string } } | null)?.cause?.code;
  return code === UNIQUE_VIOLATION || causeCode === UNIQUE_VIOLATION;
}
