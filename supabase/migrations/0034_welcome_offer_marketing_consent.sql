-- WELCOME10 requires recorded email + SMS marketing consent and a phone on the
-- profile (Georgian Art. 12 direct marketing). Consent timestamps live in
-- auth.users.raw_user_meta_data; phone is denormalised onto profiles.

alter table public.profiles
  add column if not exists phone text not null default '';

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta_skin_type text := nullif(new.raw_user_meta_data->>'skinType', '');
begin
  insert into public.profiles (id, email, first_name, last_name, skin_type, phone)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'firstName', ''),
    coalesce(new.raw_user_meta_data->>'lastName', ''),
    case
      when meta_skin_type in ('normal','oily','dry','combination','sensitive')
        then meta_skin_type
      else null
    end,
    left(coalesce(nullif(trim(new.raw_user_meta_data->>'phone'), ''), ''), 40)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create or replace function public.welcome_offer_marketing_ok(p_user_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from auth.users u
    join public.profiles p on p.id = u.id
    where u.id = p_user_id
      and nullif(trim(coalesce(u.raw_user_meta_data->>'marketingEmailOptInAt', '')), '') is not null
      and nullif(trim(coalesce(u.raw_user_meta_data->>'marketingSmsOptInAt', '')), '') is not null
      and nullif(trim(coalesce(p.phone, '')), '') is not null
  );
$$;

revoke all on function public.welcome_offer_marketing_ok(uuid) from public, anon, authenticated;
grant execute on function public.welcome_offer_marketing_ok(uuid) to authenticated, service_role;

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
      when not public.welcome_offer_marketing_ok((select auth.uid())) then false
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
     and public.welcome_offer_marketing_ok(v_user_id)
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
grant execute on function public.price_order_with_welcome_offer(uuid, numeric, numeric, numeric)
  to service_role;
