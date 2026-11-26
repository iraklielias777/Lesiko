-- A copy of each shopper's browser cart, so a reminder can link back to it
-- (/cart/restore/<id>) and a checkout has a record from the moment it opens.
-- Lines hold ids and quantities only; prices come from the live catalogue on
-- restore. Written and read only by the analytics Edge Function.
create table if not exists public.carts (
  id                   uuid primary key,
  secret_hash          text not null,
  items                jsonb not null default '[]'::jsonb,
  checkout_id          uuid,
  checkout_started_at  timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create index if not exists carts_updated_at_idx on public.carts (updated_at);

alter table public.carts enable row level security;
revoke all on public.carts from anon, authenticated;
