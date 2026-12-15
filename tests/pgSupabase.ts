import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

/**
 * Base PostgreSQL en mémoire (tests seulement) avec le strict nécessaire de Supabase :
 * rôles, auth.uid(), auth.users, storage.objects. Toutes les migrations du dépôt y sont rejouées,
 * pour tester les règles d'accès (RLS) comme en ligne.
 */
const STUBS = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema storage; create schema extensions;
grant usage on schema auth, storage to anon, authenticated, service_role;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb, created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.role() returns text language sql stable as $$ select current_setting('request.jwt.claim.role', true) $$;
create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
grant execute on function auth.uid(), auth.role(), auth.jwt() to anon, authenticated, service_role;
create table storage.buckets (id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid, metadata jsonb, created_at timestamptz default now());
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant execute on function storage.foldername(text) to anon, authenticated, service_role;
grant select, insert, update, delete on storage.objects to authenticated;
`;

export async function supabaseDb() {
  const db = new PGlite();
  await db.exec(STUBS);
  const dir = join(process.cwd(), "supabase", "migrations");
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".sql")).sort()) {
    const sql = readFileSync(join(dir, f), "utf8").replace(/create extension[^;]*;/gi, "");
    try { await db.exec(sql); } catch (e) { throw new Error(`${f} : ${(e as Error).message}`); }
  }
  return db;
}

/** Exécute une requête en tant qu'utilisateur connecté (comme une requête du navigateur). */
export async function asUser<T = Record<string, unknown>>(db: PGlite, uid: string, sql: string, params: unknown[] = []): Promise<T[]> {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role authenticated; select set_config('request.jwt.claim.sub', '${uid}', true);`);
    return (await tx.query<T>(sql, params)).rows;
  });
}

export async function addUser(db: PGlite, id: string, email = `${id.slice(0, 8)}@test.local`) {
  await db.query("insert into auth.users (id, email) values ($1, $2)", [id, email]);
}
