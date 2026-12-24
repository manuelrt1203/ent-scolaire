#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
# Base jetable isolée. Les services GoTrue, Storage et pg_cron sont simulés
# uniquement pour exécuter les migrations et les vérifications PostgreSQL.
container=$(docker run --rm -d --network none -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine)
trap 'docker stop "$container" >/dev/null' EXIT
docker exec "$container" sh -ec '
d="$(pg_config --sharedir)/extension"
echo "default_version = '\''1.0'\''" > "$d/pg_cron.control"
cat > "$d/pg_cron--1.0.sql" << "SQL"
create schema cron;
create function cron.schedule(text,text,text) returns bigint language sql as $$ select 1::bigint $$;
SQL'
for i in $(seq 1 20); do
  if docker exec "$container" pg_isready -h 127.0.0.1 -U postgres >/dev/null; then break; fi
  sleep 1
done
{
cat <<'SQL'
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create schema storage;
create schema extensions;
grant usage on schema auth,storage to anon,authenticated,service_role;
alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
create table auth.users (id uuid primary key, instance_id uuid, aud text, role text, email text, encrypted_password text, email_confirmed_at timestamptz, raw_app_meta_data jsonb, raw_user_meta_data jsonb, created_at timestamptz, updated_at timestamptz, confirmation_token text, recovery_token text, email_change_token_new text, email_change text);
create table auth.identities (id uuid primary key, user_id uuid, provider_id text, identity_data jsonb, provider text, last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz);
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key, bucket_id text, name text, owner uuid, owner_id text);
create function storage.foldername(text) returns text[] language sql immutable as $$ select regexp_split_to_array($1, '/') $$;
SQL
for migration in supabase/migrations/*.sql; do
  printf '\\echo %s\n' "$migration"
  cat "$migration"
  printf '\n'
done
cat supabase/seed.sql scripts/recette/circuit-bulletins.sql scripts/recette/planning-appel.sql
} | docker exec -i "$container" psql -U postgres -q -v ON_ERROR_STOP=1
