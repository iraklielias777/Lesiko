-- Transactional integration checks for the welcome-offer state machine.
-- Safe against a linked test project: every fixture is rolled back.
begin;

do $test$
declare
  v_user_id uuid := '91000000-0000-4000-8000-000000000001';
  v_legacy_user_id uuid := '91000000-0000-4000-8000-000000000002';
  v_first_order uuid := gen_random_uuid();
  v_second_order uuid := gen_random_uuid();
  v_third_order uuid := gen_random_uuid();
  v_guest_order uuid := gen_random_uuid();
  v_legacy_paid uuid := gen_random_uuid();
  v_legacy_order uuid := gen_random_uuid();
  v_price record;
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, confirmation_token, email_change,
    email_change_token_new, recovery_token
  ) values
    (
      '00000000-0000-0000-0000-000000000000', v_user_id,
      'authenticated', 'authenticated', 'welcome-test@example.com', '',
      now(), '{}',
      jsonb_build_object(
        'marketingEmailOptInAt', now()::text,
        'marketingSmsOptInAt', now()::text,
        'phone', '+995555000111'
      ),
      now(), now(), '', '', '', ''
    ),
    (
      '00000000-0000-0000-0000-000000000000', v_legacy_user_id,
      'authenticated', 'authenticated', 'welcome-legacy@example.com', '',
      now(), '{}',
      jsonb_build_object(
        'marketingEmailOptInAt', now()::text,
        'marketingSmsOptInAt', now()::text,
        'phone', '+995555000222'
      ),
      now(), now(), '', '', '', ''
    );

  update public.profiles
     set phone = '+995555000111'
   where id = v_user_id;
  update public.profiles
     set phone = '+995555000222'
   where id = v_legacy_user_id;

  insert into public.orders (
    id, order_number, user_id, customer_email, subtotal, shipping, tax, total
  ) values
    (v_guest_order, 'WELCOMETEST-GUEST', null, 'guest@example.com', 50, 7, 0, 57),
    (v_first_order, 'WELCOMETEST-1', v_user_id, 'welcome-test@example.com', 0, 0, 0, 0),
    (v_second_order, 'WELCOMETEST-2', v_user_id, 'welcome-test@example.com', 0, 0, 0, 0),
    (v_third_order, 'WELCOMETEST-3', v_user_id, 'welcome-test@example.com', 0, 0, 0, 0),
    (
      v_legacy_paid, 'WELCOMETEST-LEGACY-PAID', null,
      'welcome-legacy@example.com', 10, 0, 0, 10
    ),
    (
      v_legacy_order, 'WELCOMETEST-LEGACY-NEW', v_legacy_user_id,
      'welcome-legacy@example.com', 0, 0, 0, 0
    );

  update public.orders set payment_status = 'paid' where id = v_legacy_paid;

  select * into v_price
  from public.price_order_with_welcome_offer(v_guest_order, 50, 7, 0.08);
  if v_price.discount_amount <> 0 then
    raise exception 'guest order received a welcome discount';
  end if;

  -- Without marketing consent + phone, an authenticated order must not discount.
  update public.profiles set phone = '' where id = v_user_id;
  select * into v_price
  from public.price_order_with_welcome_offer(v_third_order, 100, 15, 0.08);
  if v_price.discount_amount <> 0 then
    raise exception 'order without phone still received a welcome discount';
  end if;
  update public.profiles set phone = '+995555000111' where id = v_user_id;

  select * into v_price
  from public.price_order_with_welcome_offer(v_first_order, 123.45, 15, 0.08);
  if v_price.discount_amount <> 12.35
     or v_price.tax <> 8.89
     or v_price.total <> 134.99
     or v_price.discount_code <> 'WELCOME10' then
    raise exception 'eligible pricing or rounding failed: %', row_to_json(v_price);
  end if;

  select * into v_price
  from public.price_order_with_welcome_offer(v_second_order, 100, 15, 0.08);
  if v_price.discount_amount <> 0 then
    raise exception 'a concurrent order bypassed the existing reservation';
  end if;

  update public.orders set status = 'Cancelled' where id = v_first_order;
  if exists (
    select 1 from public.welcome_offer_claims where user_id = v_user_id
  ) then
    raise exception 'cancellation did not release the reservation';
  end if;

  select * into v_price
  from public.price_order_with_welcome_offer(v_second_order, 100, 15, 0.08);
  if v_price.discount_amount <> 10 then
    raise exception 'released offer was not reservable by the next order';
  end if;

  update public.orders set payment_status = 'paid' where id = v_second_order;
  if not exists (
    select 1 from public.welcome_offer_claims
    where user_id = v_user_id and order_id = v_second_order and redeemed_at is not null
  ) then
    raise exception 'paid order did not redeem the claim';
  end if;

  select * into v_price
  from public.price_order_with_welcome_offer(v_third_order, 100, 15, 0.08);
  if v_price.discount_amount <> 0 then
    raise exception 'redeemed account received a second discount';
  end if;

  select * into v_price
  from public.price_order_with_welcome_offer(v_legacy_order, 100, 15, 0.08);
  if v_price.discount_amount <> 0 then
    raise exception 'legacy paid order email did not block a second first-order discount';
  end if;
end
$test$;

rollback;
