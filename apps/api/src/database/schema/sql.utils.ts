import { sql } from 'drizzle-orm';

/** Renders constant values as a quoted SQL list for CHECK constraints, e.g. `'en', 'bn'`. */
export function sqlValueList(values: readonly string[]) {
  return sql.raw(values.map((value) => `'${value.replace(/'/g, "''")}'`).join(', '));
}
