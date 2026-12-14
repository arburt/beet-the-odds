import { Pool } from 'pg';

// A pool keeps a few database connections open so requests can share them.
// It reads its settings from the PG... variables in compose.yaml.
export const db = new Pool();

// True if a query failed because it broke a UNIQUE rule, like taking a username someone
// else has. 23505 is PostgreSQL's code for that.
// "error is { code: string }" makes this a type guard: after a true answer, TypeScript
// knows error has a code, without us writing "as" (which would skip the check).
export function isUniqueViolation(error: unknown): error is { code: string } {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23505';
}
