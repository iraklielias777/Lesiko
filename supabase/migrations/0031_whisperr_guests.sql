-- Stable customer ids for guest shoppers, so Whisperr can identify someone who
-- checks out without an account by an id the store issues (never the email
-- itself). One row per email address; the id never changes. Account holders
-- keep their auth user id. Read and written only by edge functions with the
-- service role.

create table if not exists public.whisperr_guests (
  email       text primary key check (email = lower(email)),
  id          uuid not null unique default gen_random_uuid(),
  created_at  timestamptz not null default now()
);

alter table public.whisperr_guests enable row level security;
revoke all on public.whisperr_guests from anon, authenticated;
