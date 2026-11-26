// Anonymous storefront counts. The browser posts a small batch; this function
// writes daily totals only. Purchases are recorded by the payments function.
// /guest returns the store's stable customer id for a guest's checkout email.
// /marketing-consent reports an account holder's recorded email opt-in to Whisperr.
// /cart/save keeps a copy of a browser cart; /cart/restore reads it back for a
// reminder's restore link.
// Deploy with verify_jwt disabled.

import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { createOrderWhisperrTracker } from '../_shared/whisperr.ts';

declare const EdgeRuntime: { waitUntil(task: Promise<unknown>): void };

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const ALLOWED = new Set(['view_item', 'view_category', 'add_to_cart', 'begin_checkout', 'search']);
const MAX_BATCH = 20;
const PER_IP_PER_MINUTE = 30;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const trackCustomer = createOrderWhisperrTracker({
  apiKey: Deno.env.get('WHISPERR_INGESTION_API_KEY'),
  resolveCustomerId: async (customerId) => customerId,
  waitUntil: (task) => EdgeRuntime.waitUntil(task),
});

const reportEmailOptIn = (customerId: string, source: 'signup' | 'checkout') =>
  trackCustomer(customerId, (events) => events.marketingConsentChanged({
    channel: 'email',
    status: 'subscribed',
    source,
    legalBasis: 'consent',
    optInLevel: 'single_opt_in',
  }));

const hits = new Map<string, number[]>();
const allow = (ip: string) => {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter(t => now - t < 60_000);
  if (recent.length >= PER_IP_PER_MINUTE) return false;
  recent.push(now);
  hits.set(ip, recent);
  return true;
};

const bot = (ua: string) => /bot|crawl|spider|preview|headless/i.test(ua);

const text = (value: unknown, max: number) =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';

const done = (status = 204) => new Response(null, { status, headers: CORS });

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * The store's own customer id for a guest at the checkout contact step: one
 * stable id per email, so Whisperr never keys a person on the address itself.
 * Account holders are identified with their auth user id in the browser.
 */
const guestId = async (body: Record<string, unknown> | null): Promise<Response> => {
  const email = text(body?.email, 160).toLowerCase();
  if (!EMAIL.test(email)) return new Response(JSON.stringify({ error: 'email' }), { status: 422, headers: { ...CORS, 'Content-Type': 'application/json' } });
  const { error: insertError } = await admin
    .from('whisperr_guests')
    .upsert({ email }, { onConflict: 'email', ignoreDuplicates: true });
  if (body?.emailOptedIn === true) {
    const { data: optedIn } = await admin.from('whisperr_guests')
      .update({ email_opted_in_at: new Date().toISOString() })
      .eq('email', email)
      .is('email_opted_in_at', null)
      .select('id');
    if (optedIn?.[0]?.id) reportEmailOptIn(optedIn[0].id, 'checkout');
  }
  const { data, error } = await admin.from('whisperr_guests').select('id').eq('email', email).maybeSingle();
  if (insertError || error || !data) {
    console.error('whisperr guest id', insertError?.message ?? error?.message);
    return done(500);
  }
  return new Response(JSON.stringify({ id: data.id }), { headers: { ...CORS, 'Content-Type': 'application/json' } });
};

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * An account holder ticked the marketing box: at sign-up (stored in the sign-up
 * metadata, possibly before any session exists) or at checkout while signed in
 * (recorded here). Each account's opt-in is reported to Whisperr once. Without a
 * session this only reports an opt-in the account already carries; it never
 * records one.
 */
const marketingConsent = async (req: Request, body: Record<string, unknown> | null): Promise<Response> => {
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
  const { data: session } = token ? await admin.auth.getUser(token) : { data: { user: null } };
  const userId = session.user?.id ?? (typeof body?.userId === 'string' && UUID.test(body.userId) ? body.userId : '');
  if (!userId) return done(422);
  const { data, error } = await admin.auth.admin.getUserById(userId);
  const user = data?.user;
  if (error || !user) return done(404);

  const userMetadata = user.user_metadata ?? {};
  const appMetadata = user.app_metadata ?? {};
  let optedInAt = typeof userMetadata.marketingEmailOptInAt === 'string' ? userMetadata.marketingEmailOptInAt : '';
  if (!optedInAt && session.user) {
    optedInAt = new Date().toISOString();
    await admin.auth.admin.updateUserById(userId, { user_metadata: { ...userMetadata, marketingEmailOptInAt: optedInAt } });
  }
  if (!optedInAt || appMetadata.marketingConsentReportedAt) return done();

  const { error: markError } = await admin.auth.admin.updateUserById(userId, {
    app_metadata: { ...appMetadata, marketingConsentReportedAt: new Date().toISOString() },
  });
  if (markError) return done(500);
  reportEmailOptIn(userId, body?.source === 'checkout' ? 'checkout' : 'signup');
  return done();
};

const sha256 = async (value: string) => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
};

const VARIANT_ID = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_CART_LINES = 50;

/**
 * The browser's cart, saved after each change. Only the browser that created a
 * cart holds its secret, so only it can overwrite the copy; the restore link
 * reads it with the cart id alone. A checkout id arriving for the first time
 * stamps when that checkout opened.
 */
const saveCart = async (body: Record<string, unknown> | null): Promise<Response> => {
  const id = text(body?.cartId, 36);
  const secret = text(body?.secret, 80);
  if (!UUID.test(id) || secret.length < 16) return done(422);
  const lines = Array.isArray(body?.items) ? body.items.slice(0, MAX_CART_LINES) : [];
  const items = lines.flatMap((line) => {
    if (!line || typeof line !== 'object') return [];
    const productId = text((line as Record<string, unknown>).productId, 36);
    const variantId = text((line as Record<string, unknown>).variantId, 64);
    const quantity = Number((line as Record<string, unknown>).quantity);
    if (!UUID.test(productId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) return [];
    return [{ product_id: productId, variant_id: VARIANT_ID.test(variantId) ? variantId : null, quantity }];
  });
  const checkoutId = text(body?.checkoutId, 36);

  const secretHash = await sha256(secret);
  const { data: existing, error: readError } = await admin
    .from('carts').select('secret_hash, checkout_id').eq('id', id).maybeSingle();
  if (readError) return done(500);
  if (existing && existing.secret_hash !== secretHash) return done(403);

  const now = new Date().toISOString();
  const row: Record<string, unknown> = {
    id,
    secret_hash: secretHash,
    items,
    checkout_id: UUID.test(checkoutId) ? checkoutId : null,
    updated_at: now,
  };
  if (row.checkout_id && existing?.checkout_id !== row.checkout_id) row.checkout_started_at = now;
  const { error } = await admin.from('carts').upsert(row, { onConflict: 'id' });
  if (error) {
    console.error('cart save', error.message);
    return done(500);
  }
  return done();
};

const restoreCart = async (body: Record<string, unknown> | null): Promise<Response> => {
  const id = text(body?.cartId, 36);
  if (!UUID.test(id)) return done(422);
  const { data, error } = await admin.from('carts').select('items').eq('id', id).maybeSingle();
  if (error) return done(500);
  if (!data) return done(404);
  return new Response(JSON.stringify({ items: data.items }), { headers: { ...CORS, 'Content-Type': 'application/json' } });
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return done();
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: CORS });

  const ua = req.headers.get('user-agent') || '';
  if (bot(ua)) return done();

  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
  if (!allow(ip)) return done(429);

  const body = await req.json().catch(() => null);
  const path = new URL(req.url).pathname;
  if (path.endsWith('/guest')) return await guestId(body);
  if (path.endsWith('/marketing-consent')) return await marketingConsent(req, body);
  if (path.endsWith('/cart/save')) return await saveCart(body);
  if (path.endsWith('/cart/restore')) return await restoreCart(body);
  const session = text(body?.session, 80);
  const events = Array.isArray(body?.events) ? body.events.slice(0, MAX_BATCH) : [];
  if (!session || events.length === 0) return done();

  for (const raw of events) {
    if (!raw || typeof raw !== 'object') continue;
    const event = text(raw.event, 32);
    if (!ALLOWED.has(event)) continue;
    const productId = text(raw.productId, 40);
    const category = text(raw.category, 80);
    const search = text(raw.search, 80);
    if (search.includes('@')) continue;
    const { error } = await admin.rpc('record_store_event', {
      p_event: event,
      p_session: session,
      p_product_id: /^[0-9a-f-]{36}$/i.test(productId) ? productId : null,
      p_category: category || null,
      p_search: search || null,
      p_count: 1,
    });
    if (error) console.error('record_store_event', error.message);
  }

  return done();
});
