-- When a guest ticked the marketing email box at checkout. Account holders'
-- opt-ins are kept in their auth user metadata (marketingEmailOptInAt).
alter table public.whisperr_guests
  add column if not exists email_opted_in_at timestamptz;
