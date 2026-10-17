-- Account-bound welcome offer.
--
-- The browser may advertise the offer, but it never decides eligibility or
-- the amount. A claim row is the single reservation for one auth user, which
-- prevents two concurrent pending orders from both receiving the discount.

alter table public.orders
  add column if not exists user_id uuid references auth.users(id) on delete set null,
  add column if not exists discount_code text,
  add column if not exists discount_amount numeric(10,2) not null default 0
    check (discount_amount >= 0);

create index if not exists orders_user_id_idx on public.orders (user_id, created_at desc);

create table if not exists public.welcome_offer_claims (
  user_id uuid primary key references auth.users(id) on delete cascade,
  order_id uuid not null unique references public.orders(id) on delete cascade,
  redeemed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.welcome_offer_claims enable row level security;

create policy "users read own welcome offer" on public.welcome_offer_claims
  for select using (user_id = (select auth.uid()) or (select private.is_admin()));

create policy "admins insert welcome offers" on public.welcome_offer_claims
  for insert
  with check ((select private.is_admin()));

create policy "admins update welcome offers" on public.welcome_offer_claims
  for update
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "admins delete welcome offers" on public.welcome_offer_claims
  for delete
  using ((select private.is_admin()));

create trigger welcome_offer_claims_set_updated_at
  before update on public.welcome_offer_claims
  for each row execute function public.set_updated_at();

-- Returns only the caller's own eligibility. Historical paid orders are
-- matched by email as well so an account created before orders gained user_id
-- cannot receive a second "first purchase" discount.
create or replace function public.get_welcome_offer_status()
returns table (eligible boolean, discount_percent integer, discount_code text)
language sql
security definer
set search_path = public
stable
as $$
  select
    case
      when (select auth.uid()) is null then false
      when exists (
        select 1 from public.orders o
        where o.payment_status = 'paid'
          and (
            o.user_id = (select auth.uid())
            or lower(o.customer_email) = lower(coalesce((select auth.jwt())->>'email', ''))
          )
      ) then false
      when exists (
        select 1 from public.welcome_offer_claims c
        where c.user_id = (select auth.uid())
      ) then false
      else true
    end,
    10,
    'WELCOME10';
$$;

revoke all on function public.get_welcome_offer_status() from public, anon, authenticated;
grant execute on function public.get_welcome_offer_status() to authenticated;

-- Shared pricing primitive used by create_pending_order and the payments Edge
-- Function after it has repriced every line from the live catalogue.
create or replace function public.price_order_with_welcome_offer(
  p_order_id uuid,
  p_subtotal numeric,
  p_shipping numeric,
  p_tax_rate numeric
)
returns table (
  subtotal numeric,
  discount_amount numeric,
  shipping numeric,
  tax numeric,
  total numeric,
  discount_code text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_email text;
  v_claim_order_id uuid;
  v_claim_redeemed_at timestamptz;
  v_subtotal numeric := round(greatest(0, coalesce(p_subtotal, 0)), 2);
  v_shipping numeric := round(greatest(0, coalesce(p_shipping, 0)), 2);
  v_tax_rate numeric := greatest(0, coalesce(p_tax_rate, 0));
  v_discount numeric := 0;
  v_tax numeric;
  v_total numeric;
  v_code text;
begin
  select o.user_id, lower(o.customer_email)
    into v_user_id, v_email
  from public.orders o
  where o.id = p_order_id
  for update;

  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;

  if v_user_id is not null
     and not exists (
       select 1 from public.orders paid
       where paid.id <> p_order_id
         and paid.payment_status = 'paid'
         and (paid.user_id = v_user_id or lower(paid.customer_email) = v_email)
     ) then
    insert into public.welcome_offer_claims (user_id, order_id)
    values (v_user_id, p_order_id)
    on conflict (user_id) do nothing;

    select c.order_id, c.redeemed_at
      into v_claim_order_id, v_claim_redeemed_at
    from public.welcome_offer_claims c
    where c.user_id = v_user_id;

    if v_claim_order_id = p_order_id and v_claim_redeemed_at is null then
      v_discount := round(v_subtotal * 0.10, 2);
      v_code := 'WELCOME10';
    end if;
  end if;

  v_tax := round((v_subtotal - v_discount) * v_tax_rate, 2);
  v_total := round(v_subtotal - v_discount + v_shipping + v_tax, 2);

  update public.orders
     set subtotal = v_subtotal,
         discount_amount = v_discount,
         discount_code = v_code,
         shipping = v_shipping,
         tax = v_tax,
         total = v_total
   where id = p_order_id;

  return query
    select v_subtotal, v_discount, v_shipping, v_tax, v_total, v_code;
end;
$$;

revoke all on function public.price_order_with_welcome_offer(uuid, numeric, numeric, numeric)
  from public, anon, authenticated;
grant execute on function public.price_order_with_welcome_offer(uuid, numeric, numeric, numeric) to service_role;

-- Gateway callbacks and manual admin payment/status changes both pass through
-- this trigger, so redemption cannot be skipped by using a different UI.
create or replace function public.sync_welcome_offer_claim()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.discount_code is distinct from 'WELCOME10' or new.user_id is null then
    return new;
  end if;

  if new.payment_status = 'paid' and old.payment_status is distinct from 'paid' then
    update public.welcome_offer_claims
       set redeemed_at = coalesce(redeemed_at, now())
     where user_id = new.user_id and order_id = new.id;
  elsif (
    (new.payment_status = 'failed' and old.payment_status is distinct from new.payment_status)
    or (new.status = 'Cancelled' and old.status is distinct from new.status)
  ) then
    delete from public.welcome_offer_claims
     where user_id = new.user_id and order_id = new.id and redeemed_at is null;
  end if;

  return new;
end;
$$;

create trigger orders_sync_welcome_offer
  after update of payment_status, status on public.orders
  for each row execute function public.sync_welcome_offer_claim();

revoke execute on function public.sync_welcome_offer_claim() from public, anon, authenticated;

-- Account ownership is stronger than an editable checkout email. Email remains
-- as a compatibility path for orders written before this migration.
drop policy if exists "customers read own orders" on public.orders;
create policy "customers read own orders" on public.orders
  for select using (
    (select private.is_admin())
    or user_id = (select auth.uid())
    or lower(customer_email) = lower(coalesce((select auth.jwt())->>'email', ''))
  );

drop policy if exists "customers read own order items" on public.order_items;
create policy "customers read own order items" on public.order_items
  for select using (
    (select private.is_admin())
    or exists (
      select 1 from public.orders o
      where o.id = order_items.order_id
        and (
          o.user_id = (select auth.uid())
          or lower(o.customer_email) = lower(coalesce((select auth.jwt())->>'email', ''))
        )
    )
  );

-- Replace the order RPC because its return shape now includes the authoritative
-- total used by chat requests and the payment bootstrap.
drop function if exists public.create_pending_order(jsonb, jsonb);

create function public.create_pending_order(p_order jsonb, p_items jsonb)
returns table (
  order_id uuid,
  public_token uuid,
  order_number text,
  subtotal numeric,
  discount_amount numeric,
  shipping numeric,
  tax numeric,
  total numeric,
  discount_code text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email        text := lower(trim(coalesce(p_order->>'customerEmail', '')));
  v_auth_email   text := lower(coalesce((select auth.jwt())->>'email', ''));
  v_user_id      uuid := (select auth.uid());
  v_forwarded    text := coalesce(nullif(current_setting('request.headers', true), '')::jsonb->>'x-forwarded-for', '');
  v_ip           text := nullif(trim(split_part(v_forwarded, ',', 1)), '');
  v_order_id     uuid := gen_random_uuid();
  v_token        uuid := gen_random_uuid();
  v_order_number text := coalesce(
                    nullif(trim(p_order->>'orderNumber'), ''),
                    'LK' || right((floor(extract(epoch from clock_timestamp()) * 1000))::bigint::text, 8)
                  );
  v_item         jsonb;
  v_qty          integer;
  v_count        integer;
  v_quote        jsonb;
  v_fee          numeric;
  v_subtotal     numeric := greatest(0, coalesce((p_order->>'subtotal')::numeric, 0));
  v_shipping     numeric := greatest(0, coalesce((p_order->>'shipping')::numeric, 0));
  v_tax_rate     numeric := 0.08;
  v_priced       record;
begin
  perform public.retire_stale_pending_orders();

  if v_email = '' or position('@' in v_email) = 0 then
    raise exception 'A valid email address is required' using errcode = '22023';
  end if;
  if v_user_id is not null and v_auth_email <> v_email then
    raise exception 'Signed-in orders must use the account email' using errcode = '22023';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Your bag is empty' using errcode = '22023';
  end if;

  select count(*) into v_count from public.orders
   where lower(customer_email) = v_email and created_at > now() - interval '10 minutes';
  if v_count >= 5 then
    raise exception 'Too many checkout attempts for this email. Please wait a few minutes and try again.' using errcode = 'P0001';
  end if;

  if v_ip is not null then
    select count(*) into v_count from public.orders
     where client_ip = v_ip and created_at > now() - interval '10 minutes';
    if v_count >= 12 then
      raise exception 'Too many checkout attempts. Please wait a few minutes and try again.' using errcode = 'P0001';
    end if;
  end if;

  select count(*) into v_count from public.orders where created_at > now() - interval '1 minute';
  if v_count >= 60 then
    raise exception 'Checkout is busy right now. Please try again in a moment.' using errcode = 'P0001';
  end if;

  if p_order ? 'shippingQuote' and jsonb_typeof(p_order->'shippingQuote') = 'object' then
    v_fee := greatest(0, coalesce(nullif(p_order->'shippingQuote'->>'fee', '')::numeric, 0));
    v_shipping := v_fee;
    v_quote := jsonb_strip_nulls(jsonb_build_object(
      'source',            left(coalesce(p_order->'shippingQuote'->>'source', 'fallback'), 32),
      'providerId',        case when (p_order->'shippingQuote'->>'providerId') ~ '^[0-9]+$'
                           then (p_order->'shippingQuote'->>'providerId')::bigint end,
      'providerName',      left(coalesce(p_order->'shippingQuote'->>'providerName', ''), 120),
      'logoUrl',           left(coalesce(p_order->'shippingQuote'->>'logoUrl', ''), 500),
      'fee',               v_fee,
      'etaMinutes',        case when (p_order->'shippingQuote'->>'etaMinutes') ~ '^[0-9]+$'
                           then (p_order->'shippingQuote'->>'etaMinutes')::integer end,
      'parcelDimensionId', case when (p_order->'shippingQuote'->>'parcelDimensionId') ~ '^[0-9]+$'
                           then (p_order->'shippingQuote'->>'parcelDimensionId')::bigint end,
      'fromLat',           nullif(p_order->'shippingQuote'->>'fromLat', '')::double precision,
      'fromLng',           nullif(p_order->'shippingQuote'->>'fromLng', '')::double precision,
      'toLat',             nullif(p_order->'shippingQuote'->>'toLat', '')::double precision,
      'toLng',             nullif(p_order->'shippingQuote'->>'toLng', '')::double precision,
      'quotedAt',          left(coalesce(p_order->'shippingQuote'->>'quotedAt', ''), 40)
    ));
  end if;

  select coalesce((content->>'taxRate')::numeric, 0.08)
    into v_tax_rate
  from public.site_content
  where key = 'store_settings';
  v_tax_rate := coalesce(v_tax_rate, 0.08);

  insert into public.orders (
    id, order_number, user_id, customer_email, customer_name, shipping_address,
    payment_status, status, subtotal, shipping, tax, total,
    public_token, flitt_order_id, client_ip, shipping_quote
  ) values (
    v_order_id, v_order_number, v_user_id, v_email,
    nullif(trim(coalesce(p_order->>'customerName', '')), ''),
    coalesce(p_order->'shippingAddress', '{}'::jsonb),
    'pending', 'Processing', v_subtotal, v_shipping, 0, v_subtotal + v_shipping,
    v_token, v_order_number, v_ip, v_quote
  );

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_qty := coalesce((v_item->>'quantity')::integer, 0);
    if v_qty <= 0 then
      raise exception 'Line quantity must be at least 1' using errcode = '22023';
    end if;
    insert into public.order_items (order_id, product_id, product_name, variant_name, quantity, price)
    values (
      v_order_id,
      nullif(v_item->>'productId', '')::uuid,
      coalesce(nullif(trim(coalesce(v_item->>'productName', '')), ''), 'Item'),
      nullif(trim(coalesce(v_item->>'variantName', '')), ''),
      v_qty,
      greatest(0, coalesce((v_item->>'price')::numeric, 0))
    );
  end loop;

  select * into v_priced
  from public.price_order_with_welcome_offer(v_order_id, v_subtotal, v_shipping, v_tax_rate);

  return query select
    v_order_id, v_token, v_order_number,
    v_priced.subtotal, v_priced.discount_amount, v_priced.shipping,
    v_priced.tax, v_priced.total, v_priced.discount_code;
end;
$$;

revoke all on function public.create_pending_order(jsonb, jsonb) from public;
grant execute on function public.create_pending_order(jsonb, jsonb) to anon, authenticated;
