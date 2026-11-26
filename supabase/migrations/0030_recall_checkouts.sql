-- Abandoned-checkout handoff to Whisperr Recall.
--
-- recall_checkouts is one shopper's checkout once the form has saved a phone:
-- the cart lines, the contact they gave, whether they ticked the call consent
-- box (and the exact wording they saw), the Recall token their return link
-- carried, and the order it became. The id is the cart's external_id at Recall
-- and the capability in the restore link, so it is never listed to the browser.
--
-- recall_events is the outbox. Every event is written here before it is sent,
-- keeps its event_id across retries (Recall ignores duplicates), and records
-- the last response so failures can be read back and replayed.
--
-- Only the recall-checkout and payments edge functions touch either table,
-- with the service role.

create table if not exists public.recall_checkouts (
  id             uuid primary key default gen_random_uuid(),
  seq            integer not null default 0,
  status         text not null default 'open'
                 check (status in ('open', 'placed')),
  phone          text not null,
  first_name     text,
  email          text,
  language       text not null default 'ka'
                 check (language in ('ka', 'en', 'ru')),
  consent        boolean not null default false,
  consent_text   text,
  consent_at     timestamptz,
  items          jsonb not null default '[]'::jsonb,
  total_cents    integer not null default 0,
  fingerprint    text,
  recall_token   text,
  order_id       uuid references public.orders(id) on delete set null,
  order_number   text,
  client_ip      text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists recall_checkouts_order_idx
  on public.recall_checkouts (order_id) where order_id is not null;
create index if not exists recall_checkouts_phone_recent_idx
  on public.recall_checkouts (phone, created_at desc);
create index if not exists recall_checkouts_ip_recent_idx
  on public.recall_checkouts (client_ip, created_at desc);

create table if not exists public.recall_events (
  event_id         text primary key,
  checkout_id      uuid references public.recall_checkouts(id) on delete cascade,
  type             text not null
                   check (type in ('checkout.started', 'checkout.updated', 'order.placed')),
  body             text not null,
  status           text not null default 'pending'
                   check (status in ('pending', 'sent', 'failed')),
  attempts         integer not null default 0,
  response_status  integer,
  response_body    text,
  last_error       text,
  next_attempt_at  timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  sent_at          timestamptz
);

create index if not exists recall_events_due_idx
  on public.recall_events (next_attempt_at) where status = 'pending';

alter table public.recall_checkouts enable row level security;
alter table public.recall_events enable row level security;

revoke all on public.recall_checkouts from anon, authenticated;
revoke all on public.recall_events from anon, authenticated;

-- One number per event, in order, even when two saves race.
create or replace function public.recall_checkout_next_seq(p_id uuid)
returns integer
language sql
security definer
set search_path = public
as $$
  update public.recall_checkouts
     set seq = seq + 1, updated_at = now()
   where id = p_id
  returning seq;
$$;

revoke all on function public.recall_checkout_next_seq(uuid) from public, anon, authenticated;
grant execute on function public.recall_checkout_next_seq(uuid) to service_role;
