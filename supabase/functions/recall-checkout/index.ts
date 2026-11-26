// Abandoned-checkout handoff to Whisperr Recall.
//
// /event    — the checkout form saved a phone (checkout.started), or the cart or
//             contact changed afterwards (checkout.updated). Prices, titles and
//             links come from the catalogue, never from the browser.
// /restore  — the link Recall sends back: returns the cart lines (no contact
//             data) and keeps the ?recall_token it carried.
// /link     — ties the checkout to the pending order it became, proven by the
//             order's public token, so the payments callback can send
//             order.placed. With `requested: true` (a chat request) it sends
//             order.placed straight away.
// /drain    — staff only (service role): delivers the queued events now and
//             returns Recall's answers, to check the connection after a change.
//
// The webhook secret never leaves the edge runtime. Deploy with verify_jwt off.

import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { resolveUnitPrice } from '../_shared/pricing.ts';
import {
  createRecallWebhook,
  normalizeGeorgianMobile,
  occurredAt,
  type RecallEvent,
} from '../_shared/recall-webhook.ts';

declare const EdgeRuntime: { waitUntil(task: Promise<unknown>): void };

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const SITE_URL_ENV = (Deno.env.get('SITE_URL') ?? '').replace(/\/+$/, '');

const MAX_LINES = 30;
const PER_IP_PER_MINUTE = 20;
const NEW_CHECKOUTS_PER_IP_PER_HOUR = 10;
const NEW_CHECKOUTS_PER_PHONE_PER_DAY = 5;

const CONSENT_TEXT: Record<Language, string> = {
  ka: 'თანახმა ვარ, LesiKo-მ დამიკავშიროს ამ ნომერზე დაუსრულებელ შეკვეთასთან დაკავშირებით — შეიძლება ხელოვნური ინტელექტის ასისტენტმა. ზარი შეიძლება ჩაიწეროს. უარის თქმა ნებისმიერ დროს შემიძლია.',
  en: 'I agree LesiKo may contact me at this number about an unfinished order — possibly by an AI assistant. Calls may be recorded. I can say stop at any time.',
  ru: 'Я согласен(на), чтобы LesiKo связался со мной по этому номеру насчёт незавершённого заказа — возможно, через ИИ-ассистента. Звонки могут записываться. Я могу отказаться в любой момент.',
};

type Language = 'ka' | 'en' | 'ru';

type StoredLine = {
  productId: string;
  variantName: string | null;
  quantity: number;
  title: string;
  priceCents: number;
  url: string;
};

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const recall = createRecallWebhook({
  admin,
  url: Deno.env.get('RECALL_WEBHOOK_URL'),
  secret: Deno.env.get('RECALL_WEBHOOK_SECRET'),
  waitUntil: (task) => EdgeRuntime.waitUntil(task),
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });

const hits = new Map<string, number[]>();
const allow = (ip: string) => {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  if (recent.length >= PER_IP_PER_MINUTE) return false;
  recent.push(now);
  hits.set(ip, recent);
  return true;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RECALL_TOKEN = /^[A-Za-z0-9._~+/=-]{8,1024}$/;

const text = (value: unknown, max: number) =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';

const languageOf = (value: unknown): Language => {
  const v = text(value, 8).toLowerCase();
  if (v.startsWith('en')) return 'en';
  if (v.startsWith('ru')) return 'ru';
  return 'ka';
};

const resolveSiteUrl = async (): Promise<string> => {
  const { data } = await admin
    .from('site_content')
    .select('content')
    .eq('key', 'store_settings')
    .maybeSingle();
  const fromSettings = String(data?.content?.siteUrl ?? '').replace(/\/+$/, '');
  return fromSettings || SITE_URL_ENV || 'https://www.lesiko.ge';
};

const parseLines = (raw: unknown) => {
  if (!Array.isArray(raw)) return [];
  const merged = new Map<string, { productId: string; variantName: string | null; quantity: number }>();
  for (const entry of raw.slice(0, MAX_LINES)) {
    if (!entry || typeof entry !== 'object') continue;
    const productId = text((entry as Record<string, unknown>).productId, 40);
    if (!UUID.test(productId)) continue;
    const variantName = text((entry as Record<string, unknown>).variantName, 120) || null;
    const quantity = Math.floor(Number((entry as Record<string, unknown>).quantity));
    if (!Number.isFinite(quantity) || quantity < 1) continue;
    const key = `${productId}:${variantName ?? ''}`;
    const prev = merged.get(key);
    merged.set(key, { productId, variantName, quantity: Math.min(99, (prev?.quantity ?? 0) + quantity) });
  }
  return [...merged.values()];
};

/** Titles, prices and links from the catalogue; unknown products are dropped. */
const priceLines = async (
  lines: { productId: string; variantName: string | null; quantity: number }[],
  language: Language,
  siteUrl: string,
): Promise<StoredLine[]> => {
  if (lines.length === 0) return [];
  const { data: products, error } = await admin
    .from('products')
    .select('id, name, name_ka, slug, price, compare_at_price, variants')
    .in('id', [...new Set(lines.map((l) => l.productId))]);
  if (error) throw error;
  const byId = new Map((products || []).map((p) => [p.id, p]));
  const priced: StoredLine[] = [];
  for (const line of lines) {
    const product = byId.get(line.productId);
    if (!product) continue;
    const variants = Array.isArray(product.variants) ? product.variants : [];
    const variant = line.variantName
      ? (variants.find((v: { name?: string }) => v?.name === line.variantName) as Record<string, unknown> | undefined)
      : undefined;
    const name = (language === 'ka' && product.name_ka) ? product.name_ka : product.name;
    priced.push({
      productId: product.id,
      variantName: variant ? line.variantName : null,
      quantity: line.quantity,
      title: variant ? `${name} (${line.variantName})` : String(name),
      priceCents: Math.round(resolveUnitPrice(product, variant) * 100),
      url: `${siteUrl}/product/${encodeURIComponent(product.slug)}`,
    });
  }
  return priced;
};

type CheckoutRow = {
  id: string;
  status: string;
  phone: string;
  first_name: string | null;
  email: string | null;
  language: Language;
  consent: boolean;
  items: StoredLine[];
  total_cents: number;
  fingerprint: string | null;
  recall_token: string | null;
};

const CHECKOUT_COLUMNS =
  'id, status, phone, first_name, email, language, consent, items, total_cents, fingerprint, recall_token';

const fingerprintOf = (row: Pick<CheckoutRow, 'phone' | 'first_name' | 'email' | 'language' | 'consent' | 'items'>) =>
  JSON.stringify({
    phone: row.phone,
    name: row.first_name ?? '',
    email: row.email ?? '',
    language: row.language,
    consent: row.consent,
    items: row.items
      .map((l) => [l.productId, l.variantName ?? '', l.quantity, l.priceCents])
      .sort((a, b) => `${a[0]}:${a[1]}`.localeCompare(`${b[0]}:${b[1]}`)),
  });

const buildEvent = (
  row: CheckoutRow,
  seq: number,
  type: 'checkout.started' | 'checkout.updated',
  siteUrl: string,
): RecallEvent => {
  const customer: Record<string, unknown> = { phone: row.phone, language: row.language };
  if (row.first_name) customer.first_name = row.first_name;
  if (row.email) customer.email = row.email;
  if (row.consent) customer.consent_basis = 'tcpa_express_written';
  return {
    event_id: `lesiko-co_${row.id}-${seq}`,
    type,
    occurred_at: occurredAt(),
    cart: {
      external_id: row.id,
      checkout_url: `${siteUrl}/checkout/restore/${row.id}`,
      currency: 'GEL',
      total_cents: row.total_cents,
      items: row.items.map((l) => ({
        title: l.title,
        quantity: l.quantity,
        price_cents: l.priceCents,
        product_id: l.productId,
        url: l.url,
      })),
    },
    customer,
  };
};

const countSince = async (column: 'client_ip' | 'phone', value: string, sinceMs: number) => {
  const { count } = await admin
    .from('recall_checkouts')
    .select('id', { count: 'exact', head: true })
    .eq(column, value)
    .gte('created_at', new Date(Date.now() - sinceMs).toISOString());
  return count ?? 0;
};

const handleEvent = async (body: Record<string, unknown>, ip: string): Promise<Response> => {
  const checkoutId = text(body.checkoutId, 40);
  const language = languageOf(body.language);
  const siteUrl = await resolveSiteUrl();
  const lines = parseLines(body.items);
  if (lines.length === 0) return json({ error: 'items' }, 422);

  const existing = UUID.test(checkoutId)
    ? (await admin.from('recall_checkouts').select(CHECKOUT_COLUMNS).eq('id', checkoutId).maybeSingle()).data as CheckoutRow | null
    : null;
  const open = existing?.status === 'open' ? existing : null;

  // A cart-only update carries no contact details; it only makes sense for a
  // checkout that is still open.
  const hasContact = body.phone !== undefined;
  if (!hasContact && !open) return json({ checkoutId: null, ended: true });

  const phone = hasContact ? normalizeGeorgianMobile(body.phone) : open!.phone;
  if (!phone) return json({ error: 'phone' }, 422);

  const items = await priceLines(lines, language, siteUrl);
  if (items.length === 0) return json({ error: 'items' }, 422);
  const totalCents = items.reduce((sum, l) => sum + l.priceCents * l.quantity, 0);

  const firstName = hasContact ? text(body.firstName, 80) || null : open!.first_name;
  const emailRaw = hasContact ? text(body.email, 160) : (open!.email ?? '');
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw) ? emailRaw.toLowerCase() : null;
  const consent = hasContact ? body.consent === true : open!.consent;
  const recallToken = text(body.recallToken, 1024);

  const draft = { phone, first_name: firstName, email, language, consent, items };
  const fingerprint = fingerprintOf(draft);

  let row: CheckoutRow;
  let type: 'checkout.started' | 'checkout.updated';

  if (open) {
    const tokenUpdate = RECALL_TOKEN.test(recallToken) && recallToken !== open.recall_token
      ? { recall_token: recallToken }
      : {};
    if (open.fingerprint === fingerprint) {
      if (Object.keys(tokenUpdate).length) {
        await admin.from('recall_checkouts').update(tokenUpdate).eq('id', open.id);
      }
      recall.drain();
      return json({ checkoutId: open.id, sent: null });
    }
    const consentChange = consent === open.consent
      ? {}
      : consent
        ? { consent_text: CONSENT_TEXT[language], consent_at: new Date().toISOString() }
        : { consent_text: null, consent_at: null };
    const { data, error } = await admin
      .from('recall_checkouts')
      .update({
        ...draft,
        ...consentChange,
        ...tokenUpdate,
        total_cents: totalCents,
        fingerprint,
        updated_at: new Date().toISOString(),
      })
      .eq('id', open.id)
      .select(CHECKOUT_COLUMNS)
      .single();
    if (error) throw error;
    row = data as CheckoutRow;
    type = 'checkout.updated';
  } else {
    if (await countSince('client_ip', ip, 60 * 60_000) >= NEW_CHECKOUTS_PER_IP_PER_HOUR
      || await countSince('phone', phone, 24 * 60 * 60_000) >= NEW_CHECKOUTS_PER_PHONE_PER_DAY) {
      return json({ error: 'Too many checkouts' }, 429);
    }
    const { data, error } = await admin
      .from('recall_checkouts')
      .insert({
        ...draft,
        consent_text: consent ? CONSENT_TEXT[language] : null,
        consent_at: consent ? new Date().toISOString() : null,
        recall_token: RECALL_TOKEN.test(recallToken) ? recallToken : null,
        total_cents: totalCents,
        fingerprint,
        client_ip: ip,
      })
      .select(CHECKOUT_COLUMNS)
      .single();
    if (error) throw error;
    row = data as CheckoutRow;
    type = 'checkout.started';
  }

  const { data: seq, error: seqError } = await admin.rpc('recall_checkout_next_seq', { p_id: row.id });
  if (seqError || typeof seq !== 'number') throw seqError ?? new Error('Could not number the event');

  const event = buildEvent(row, seq, type, siteUrl);
  await recall.enqueue(event, row.id);
  recall.drain();
  return json({ checkoutId: row.id, sent: type });
};

const handleRestore = async (body: Record<string, unknown>): Promise<Response> => {
  const checkoutId = text(body.checkoutId, 40);
  if (!UUID.test(checkoutId)) return json({ error: 'Checkout not found' }, 404);
  const { data: row } = await admin
    .from('recall_checkouts')
    .select('id, status, items, recall_token')
    .eq('id', checkoutId)
    .maybeSingle();
  if (!row) return json({ error: 'Checkout not found' }, 404);

  const recallToken = text(body.recallToken, 1024);
  if (RECALL_TOKEN.test(recallToken) && recallToken !== row.recall_token) {
    await admin.from('recall_checkouts').update({ recall_token: recallToken }).eq('id', row.id);
  }

  const items = (Array.isArray(row.items) ? row.items : []) as StoredLine[];
  return json({
    checkoutId: row.id,
    placed: row.status === 'placed',
    items: items.map((l) => ({ productId: l.productId, variantName: l.variantName, quantity: l.quantity })),
  });
};

const handleLink = async (body: Record<string, unknown>): Promise<Response> => {
  const checkoutId = text(body.checkoutId, 40);
  const orderId = text(body.orderId, 40);
  const publicToken = text(body.publicToken, 40);
  if (!UUID.test(checkoutId) || !UUID.test(orderId) || !UUID.test(publicToken)) {
    return json({ error: 'checkoutId, orderId and publicToken are required' }, 400);
  }
  const { data: order } = await admin
    .from('orders')
    .select('id, order_number')
    .eq('id', orderId)
    .eq('public_token', publicToken)
    .maybeSingle();
  if (!order) return json({ error: 'Order not found' }, 404);

  const { error } = await admin
    .from('recall_checkouts')
    .update({ order_id: order.id, order_number: order.order_number, updated_at: new Date().toISOString() })
    .eq('id', checkoutId)
    .eq('status', 'open');
  if (error) throw error;
  // The live checkout ends at "send request by chat"; that request is the order.
  if (body.requested === true) {
    EdgeRuntime.waitUntil(
      recall.endOrder(order.id).catch((err) => console.error('recall order.placed failed', err)),
    );
  }
  return json({ ok: true });
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
  if (!allow(ip)) return json({ error: 'Too many requests' }, 429);

  const route = new URL(req.url).pathname.replace(/^.*\/recall-checkout/, '') || '/';
  if (route.startsWith('/drain')) {
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
    if (!token || token !== SERVICE_ROLE_KEY) return json({ error: 'Forbidden' }, 403);
    const { data: queued, error } = await admin
      .from('recall_events')
      .select('event_id')
      .eq('status', 'pending')
      .lte('next_attempt_at', new Date().toISOString())
      .order('next_attempt_at', { ascending: true })
      .limit(10);
    if (error) return json({ error: 'Could not read the queue' }, 500);
    const results = [];
    for (const row of queued || []) results.push(await recall.deliver(row.event_id));
    return json({ results });
  }
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') return json({ error: 'Invalid body' }, 400);

  try {
    if (route.startsWith('/event')) return await handleEvent(body, ip);
    if (route.startsWith('/restore')) return await handleRestore(body);
    if (route.startsWith('/link')) return await handleLink(body);
    return json({ error: 'Not found. Try /event, /restore or /link' }, 404);
  } catch (error) {
    console.error('recall-checkout failed', error);
    return json({ error: 'Unexpected error' }, 500);
  }
});
