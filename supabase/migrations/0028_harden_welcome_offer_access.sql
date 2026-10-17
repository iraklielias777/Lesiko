-- Supabase grants new public functions to API roles through default
-- privileges, so remove those explicit grants from the internal pricing RPC.
revoke all on function public.get_welcome_offer_status()
  from public, anon, authenticated;
grant execute on function public.get_welcome_offer_status() to authenticated;

revoke all on function public.price_order_with_welcome_offer(uuid, numeric, numeric, numeric)
  from public, anon, authenticated;
grant execute on function public.price_order_with_welcome_offer(uuid, numeric, numeric, numeric)
  to service_role;

-- Keep one permissive SELECT policy. Admin write access is split by action so
-- it does not add a second SELECT policy to every claims-table read.
drop policy if exists "admins manage welcome offers" on public.welcome_offer_claims;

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
