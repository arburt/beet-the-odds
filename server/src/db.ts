import { Pool } from 'pg';

// A pool keeps a few database connections open so requests can share them.
// It reads its settings from the PG... variables in compose.yaml.
export const db = new Pool();
