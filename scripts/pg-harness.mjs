// Runs the Supabase migrations in PGlite (Postgres in memory) so data
// migrations can be tested without touching the real database.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const MIGRATIONS = join(process.cwd(), 'supabase', 'migrations');

/** Just enough of Supabase for the migrations: auth schema, auth.uid(), roles, uuid_generate_v4. */
const SUPABASE_SHIM = `
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb DEFAULT '{}'::jsonb);
  CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role; END IF;
  END $$;
  CREATE OR REPLACE FUNCTION uuid_generate_v4() RETURNS uuid LANGUAGE sql AS $$ SELECT gen_random_uuid() $$;
`;

export function migrationFiles(filter = () => true) {
  return readdirSync(MIGRATIONS).filter((f) => /^\d{3}_.*\.sql$/.test(f)).sort().filter(filter);
}

export function readMigration(file) {
  // The shim provides uuid_generate_v4; PGlite has no uuid-ossp extension.
  return readFileSync(join(MIGRATIONS, file), 'utf8').replace(/CREATE EXTENSION IF NOT EXISTS "uuid-ossp";?/gi, '');
}

export async function freshDb() {
  const db = new PGlite();
  await db.exec(SUPABASE_SHIM);
  return db;
}

export async function applyMigrations(db, files) {
  for (const file of files) {
    try {
      await db.exec(readMigration(file));
    } catch (e) {
      throw new Error(`${file}: ${e.message}`);
    }
  }
}
