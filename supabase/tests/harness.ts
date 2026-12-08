/**
 * Runs the real migration in an in-memory Postgres (PGlite), with a small stand-in for the
 * parts of Supabase it relies on: the auth.users table, auth.uid()/auth.jwt(), and the
 * `authenticated` and `anon` roles. Tests then act as a signed-in user exactly as the app will:
 * same role, same row-level security, same column grants.
 */
import { PGlite } from '@electric-sql/pglite'

/** Every migration file, in name (= date) order, as Supabase applies them. */
const MIGRATIONS = Object.entries(
  import.meta.glob<string>('../migrations/*.sql', { query: '?raw', import: 'default', eager: true }),
).sort(([a], [b]) => a.localeCompare(b)).map(([, sql]) => sql)

const SUPABASE_STUB = `
  create schema auth;
  create table auth.users (id uuid primary key, email text not null);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  create role authenticated nologin;
  create role anon nologin;
  grant usage on schema auth to authenticated, anon;
  grant execute on all functions in schema auth to authenticated, anon;
  grant usage on schema public to authenticated, anon;
  -- Like Supabase: everything new in public is open to anon and authenticated unless a migration says otherwise.
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  alter default privileges in schema public grant all on functions to anon, authenticated;

  -- Supabase Storage keeps file records in storage.objects, with RLS deciding access.
  create schema storage;
  create table storage.buckets (id text primary key, name text not null, public boolean not null default false,
    file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets,
    name text not null,
    owner uuid default auth.uid(),
    unique (bucket_id, name)
  );
  create function storage.foldername(name text) returns text[] language plpgsql immutable as $$
  declare parts text[];
  begin
    parts := string_to_array(name, '/');
    return parts[1:array_length(parts, 1) - 1];
  end $$;
  alter table storage.objects enable row level security;
  grant usage on schema storage to authenticated, anon;
  grant all on storage.objects to authenticated, anon;
  grant select on storage.buckets to authenticated, anon;
`

export interface User { id: string; email: string }

export async function freshDatabase() {
  const db = new PGlite()
  await db.exec(SUPABASE_STUB)
  if (MIGRATIONS.length === 0) throw new Error('No migrations found in supabase/migrations')
  for (const sql of MIGRATIONS) await db.exec(sql)

  let userCount = 0
  /** Adds a sign-in account (as Supabase Auth would). */
  async function createUser(): Promise<User> {
    userCount += 1
    const user = { id: crypto.randomUUID(), email: `user${userCount}@example.test` }
    await asAdmin()
    await db.query('insert into auth.users (id, email) values ($1, $2)', [user.id, user.email])
    return user
  }

  /** Back to the database owner, which bypasses security (like Supabase's service role). */
  async function asAdmin() {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false); select set_config('request.jwt.claims', '', false);`)
  }

  /** Acts as this signed-in user for every query until the next switch. */
  async function as(user: User) {
    await asAdmin()
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [user.id])
    await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: user.id, email: user.email })])
    await db.exec('set role authenticated')
  }

  async function asAnonymous() {
    await asAdmin()
    await db.exec('set role anon')
  }

  /** Runs a query and returns its rows. */
  async function rows<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    return (await db.query<T>(sql, params)).rows
  }

  /** Runs a query that must fail; returns the error message. */
  async function failure(sql: string, params: unknown[] = []): Promise<string> {
    try {
      await db.query(sql, params)
    } catch (error) {
      return (error as Error).message
    }
    throw new Error(`Expected this to fail, but it succeeded: ${sql}`)
  }

  return { db, createUser, as, asAdmin, asAnonymous, rows, failure }
}

export type TestDb = Awaited<ReturnType<typeof freshDatabase>>

/** Signs up a center with an owner, then adds staff with the given roles. */
export async function centerWithStaff(t: TestDb, name: string) {
  const owner = await t.createUser()
  await t.as(owner)
  const [{ id: centerId }] = await t.rows<{ id: string }>('select public.create_center($1, $2) as id', [name, 'Owner'])

  const staff = async (role: 'admin' | 'accountant' | 'teacher') => {
    const user = await t.createUser()
    await t.as(owner)
    const [{ token }] = await t.rows<{ token: string }>('select public.invite_staff($1, $2, $3) as token', [centerId, user.email, role])
    await t.as(user)
    await t.rows('select public.accept_invitation($1, $2)', [token, `${role} person`])
    return user
  }

  return { centerId, owner, accountant: await staff('accountant'), teacher: await staff('teacher') }
}

/** Admits a student through the real function, as the given user. */
export async function admit(t: TestDb, user: User, centerId: string, student: Record<string, unknown> = {}) {
  await t.as(user)
  const [row] = await t.rows<{ id: string; reg_id: string }>(
    'select * from public.admit_student($1, $2::jsonb)',
    [centerId, JSON.stringify({ name: 'Rahim Uddin', class_name: 'Class 9', guardian_phone1: '01711000000', monthly_fee: 1500, admission_fee: 1000, ...student })],
  )
  return row
}
