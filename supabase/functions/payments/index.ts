// Flitt payment gateway bridge.
//
// create-token  — signs POST /api/checkout/token so the browser never sees the
//                 payment secret. Amount always comes from the pending order row.
// callback      — Flitt host-to-host notification; verifies signature, marks paid.
// order-status  — confirmation polling for guests; requires orderId + publicToken
//                 (RLS blocks anon SELECT on orders).
// lookup        — guest track-order via order number + email.
// checkout-hold — records one admin alert for a pending test checkout.
// payment-status — staff set an order's payment status; the move to paid
//                 reports the paid order (admin JWT only).
//
// Deploy with verify_jwt disabled: callback has no JWT; create-token /
// order-status / lookup enforce their own checks.

import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { createOrderWhisperrTracker, resolveOrderCustomerId } from '../_shared/whisperr.ts';
import { resolveUnitPrice } from '../_shared/pricing.ts';
import { createRecallWebhook } from '../_shared/recall-webhook.ts';

declare const EdgeRuntime: { waitUntil(task: Promise<unknown>): void };

const encodeHex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const FLITT_MERCHANT_ID = Deno.env.get('FLITT_MERCHANT_ID') ?? '';
const FLITT_SECRET_KEY = Deno.env.get('FLITT_SECRET_KEY') ?? '';
const SITE_URL_ENV = (Deno.env.get('SITE_URL') ?? '').replace(/\/+$/, '');
const FLITT_API = 'https://pay.flitt.com/api/checkout/token';
/** When true, Flitt paid callback books QuickShipper. Keep false until API dispatch is verified; mirror lib/fulfilment.ts. */
const AUTO_DISPATCH_COURIER = false;

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const trackOrder = createOrderWhisperrTracker({
  apiKey: Deno.env.get('WHISPERR_INGESTION_API_KEY'),
  resolveCustomerId: (orderId) => resolveOrderCustomerId(admin, orderId),
  waitUntil: (task) => EdgeRuntime.waitUntil(task),
});

const recall = createRecallWebhook({
  admin,
  url: Deno.env.get('RECALL_WEBHOOK_URL'),
  secret: Deno.env.get('RECALL_WEBHOOK_SECRET'),
  waitUntil: (task) => EdgeRuntime.waitUntil(task),
});

type Severity = 'info' | 'warning' | 'critical';

/**
 * Operator log. Anything a person needs to act on, or — until transactional
 * email exists — needs to be told about, lands in ops_alerts and surfaces on
 * the admin dashboard. Never throws: an alert that cannot be written must not
 * take a payment down with it.
 */
const alert = async (
  kind: string,
  severity: Severity,
  message: string,
  context: Record<string, unknown> = {},
): Promise<void> => {
  const { error } = await admin.from('ops_alerts').insert({ kind, severity, message, context });
  if (error) console.error('ops_alerts insert failed', error, { kind, message });
};

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });

/**
 * Flitt signature: sha1(secret|v1|v2|…) over non-empty params sorted by key.
 * Empty strings are omitted; numeric 0 must stay ("0").
 */
const sha1Hex = async (payload: string): Promise<string> => {
  const data = new TextEncoder().encode(payload);
  const digest = await crypto.subtle.digest('SHA-1', data);
  return encodeHex(new Uint8Array(digest));
};

const buildSignature = async (
  params: Record<string, unknown>,
  secret: string,
): Promise<string> => {
  const parts = Object.keys(params)
    .filter((key) => {
      if (key === 'signature' || key === 'response_signature_string') return false;
      const value = params[key];
      return value !== undefined && value !== null && String(value) !== '';
    })
    .sort()
    .map((key) => String(params[key]));

  return sha1Hex([secret, ...parts].join('|'));
};

const verifySignature = async (
  params: Record<string, unknown>,
  secret: string,
): Promise<boolean> => {
  const provided = String(params.signature ?? '');
  if (!provided) return false;
  const expected = await buildSignature(params, secret);
  return expected === provided.toLowerCase();
};

// Admin → SEO is the single place the store's address lives; the SITE_URL
// secret is only a fallback for a project whose settings row is empty. Same
// precedence as the seo function, so the return URL Flitt sends shoppers back
// to moves with the domain the moment the admin saves it.
const resolveSiteUrl = async (): Promise<string> => {
  const { data } = await admin
    .from('site_content')
    .select('content')
    .eq('key', 'store_settings')
    .maybeSingle();
  const fromSettings = String(data?.content?.siteUrl ?? '').replace(/\/+$/, '');
  return fromSettings || SITE_URL_ENV;
};

const loadStoreSettings = async (): Promise<{
  currency: string;
  taxRate: number;
  freeShippingThreshold: number;
  shippingRate: number;
  internationalShippingRate: number;
}> => {
  const { data } = await admin
    .from('site_content')
    .select('content')
    .eq('key', 'store_settings')
    .maybeSingle();
  const content = (data?.content ?? {}) as Record<string, unknown>;
  return {
    currency: String(content.currency || 'GEL').toUpperCase(),
    taxRate: Number(content.taxRate ?? 0.08),
    freeShippingThreshold: Number(content.freeShippingThreshold ?? 100),
    shippingRate: Number(content.shippingRate ?? 10),
    internationalShippingRate: Number(content.internationalShippingRate ?? 25),
  };
};

const resolveFlatShippingRate = (
  settings: { shippingRate: number; internationalShippingRate: number },
  country?: string | null,
) => {
  const code = String(country || 'GE').trim().toUpperCase();
  if (code === 'GE') return settings.shippingRate;
  return Number.isFinite(settings.internationalShippingRate)
    ? settings.internationalShippingRate
    : settings.shippingRate;
};

const invokeDelivery = async (
  path: string,
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> => {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/delivery${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
    },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, ...(json && typeof json === 'object' ? json as Record<string, unknown> : {}) };
};

class StockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StockError';
  }
}

const variantInventory = (variant: Record<string, unknown> | undefined): number | null => {
  if (!variant) return null;
  const raw = variant.inventoryQuantity ?? variant.inventory_quantity;
  if (raw == null) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
};

const availableStock = (
  product: { inventory_quantity?: number | null; variants?: unknown },
  variantName?: string | null,
): number => {
  const variants = Array.isArray(product.variants) ? product.variants : [];
  if (variantName) {
    const match = variants.find(
      (v: { name?: string }) => v?.name === variantName,
    ) as Record<string, unknown> | undefined;
    const fromVariant = variantInventory(match);
    if (fromVariant != null) return Math.max(0, fromVariant);
  }
  return Math.max(0, Number(product.inventory_quantity ?? 0));
};

class RepriceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RepriceError';
  }
}

/**
 * Reprice order lines from live catalogue sell prices (sale `price`, not
 * compare_at), then recompute shipping/tax from flat country rates.
 * Rejects lines that exceed available stock.
 */
const repriceOrder = async (orderId: string): Promise<{
  subtotal: number;
  discountAmount: number;
  discountCode?: string;
  shipping: number;
  tax: number;
  total: number;
}> => {
  const { data: items, error: itemsError } = await admin
    .from('order_items')
    .select('id, product_id, variant_name, quantity, product_name')
    .eq('order_id', orderId);

  if (itemsError) throw itemsError;
  if (!items?.length) {
    throw new Error('Order has no line items');
  }

  const productIds = [...new Set(items.map((i) => i.product_id).filter(Boolean))];
  const { data: products, error: productsError } = await admin
    .from('products')
    .select('id, price, compare_at_price, inventory_quantity, variants')
    .in('id', productIds);

  if (productsError) throw productsError;

  const byId = new Map((products || []).map((p) => [p.id, p]));
  let subtotal = 0;

  for (const item of items) {
    const product = byId.get(item.product_id);
    if (!product) {
      throw new Error(`Product ${item.product_id} is no longer available`);
    }

    const qty = Number(item.quantity) || 0;
    const stock = availableStock(product, item.variant_name);
    if (qty > stock) {
      throw new StockError(
        `Insufficient stock for ${item.product_name || item.product_id} (need ${qty}, have ${stock})`,
      );
    }

    const variants = Array.isArray(product.variants) ? product.variants : [];
    const match = item.variant_name
      ? (variants.find((v: { name?: string }) => v?.name === item.variant_name) as Record<string, unknown> | undefined)
      : undefined;
    const unit = resolveUnitPrice(product, match);

    if (!Number.isFinite(unit) || unit < 0) {
      throw new Error(`Invalid price for product ${item.product_id}`);
    }

    const { error: lineError } = await admin
      .from('order_items')
      .update({ price: unit })
      .eq('id', item.id);
    if (lineError) throw lineError;

    subtotal += unit * qty;
  }

  // Round money to cents/tetri before shipping/tax so Flitt minor units match.
  subtotal = Math.round(subtotal * 100) / 100;

  const settings = await loadStoreSettings();
  const { data: orderRow } = await admin
    .from('orders')
    .select('shipping_address, shipping_quote')
    .eq('id', orderId)
    .maybeSingle();
  const shippingAddress = (orderRow?.shipping_address ?? null) as Record<string, unknown> | null;
  const country = shippingAddress?.country != null ? String(shippingAddress.country) : 'GE';
  let shipping = resolveFlatShippingRate(settings, country);
  if (settings.freeShippingThreshold > 0 && subtotal >= settings.freeShippingThreshold) {
    shipping = 0;
  }
  shipping = Math.round(shipping * 100) / 100;

  const { data: pricedRows, error: orderError } = await admin.rpc(
    'price_order_with_welcome_offer',
    {
      p_order_id: orderId,
      p_subtotal: subtotal,
      p_shipping: shipping,
      p_tax_rate: settings.taxRate,
    },
  );
  if (orderError) throw orderError;
  const priced = Array.isArray(pricedRows) ? pricedRows[0] : pricedRows;
  if (!priced) throw new Error('Order pricing did not return a result');

  return {
    subtotal: Number(priced.subtotal),
    discountAmount: Number(priced.discount_amount || 0),
    discountCode: priced.discount_code || undefined,
    shipping: Number(priced.shipping),
    tax: Number(priced.tax),
    total: Number(priced.total),
  };
};

const parseBody = async (req: Request): Promise<Record<string, unknown>> => {
  const contentType = req.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') return {};
    // Flitt sometimes wraps the payload as { response: { ... } }.
    const nested = (body as { response?: unknown }).response;
    if (nested && typeof nested === 'object') return nested as Record<string, unknown>;
    return body as Record<string, unknown>;
  }
  if (
    contentType.includes('application/x-www-form-urlencoded') ||
    contentType.includes('multipart/form-data')
  ) {
    const form = await req.formData();
    const out: Record<string, unknown> = {};
    for (const [key, value] of form.entries()) {
      out[key] = typeof value === 'string' ? value : value.name;
    }
    return out;
  }
  // Last resort: try JSON, then form text.
  const text = await req.text();
  if (!text) return {};
  try {
    const parsed = JSON.parse(text);
    if (parsed?.response && typeof parsed.response === 'object') return parsed.response;
    if (parsed && typeof parsed === 'object') return parsed;
  } catch {
    /* fall through */
  }
  const params = new URLSearchParams(text);
  return Object.fromEntries(params.entries());
};

const createToken = async (req: Request): Promise<Response> => {
  if (!FLITT_MERCHANT_ID || !FLITT_SECRET_KEY) {
    return json({ error: 'Flitt is not configured on the server' }, 503);
  }

  const body = await parseBody(req);
  const orderId = String(body.orderId ?? '');
  if (!orderId) return json({ error: 'orderId is required' }, 400);

  const { data: order, error } = await admin
    .from('orders')
    .select('id, order_number, customer_email, payment_status, total, flitt_order_id, public_token')
    .eq('id', orderId)
    .maybeSingle();

  if (error || !order) return json({ error: 'Order not found' }, 404);
  if (order.payment_status === 'paid') {
    return json({ error: 'Order is already paid' }, 409);
  }
  if (order.payment_status === 'failed') {
    // Allow retry by resetting to pending when minting a fresh token.
    await admin.from('orders').update({ payment_status: 'pending' }).eq('id', orderId);
  }

  const siteUrl = await resolveSiteUrl();
  if (!siteUrl) {
    return json({
      error: 'SITE_URL is not configured. Set the edge secret or Admin → SEO site address.',
    }, 503);
  }
  const publicToken = String(order.public_token || '').trim();
  if (!publicToken) {
    return json({ error: 'Order is missing its access token' }, 500);
  }

  let priced: {
    subtotal: number;
    discountAmount: number;
    discountCode?: string;
    shipping: number;
    tax: number;
    total: number;
  };
  try {
    priced = await repriceOrder(orderId);
  } catch (err) {
    console.error('repriceOrder failed', err);
    await alert(
      err instanceof StockError ? 'checkout_stock_short' : 'checkout_reprice_failed',
      err instanceof StockError || err instanceof RepriceError ? 'warning' : 'critical',
      err instanceof Error ? err.message : 'Could not reprice order',
      { orderId, orderNumber: order.order_number },
    );
    if (err instanceof StockError) {
      // Stock ran short during repricing, so no payment token is minted and the
      // shopper is stopped at checkout.
      trackOrder(orderId, (events) => events.checkoutBlockedByStockShort({
        orderId,
        orderNumber: order.order_number,
        blockReason: 'stock_short',
      }));
    }
    const status = err instanceof StockError ? 409 : 400;
    return json({
      error: err instanceof Error ? err.message : 'Could not reprice order',
    }, status);
  }

  const settings = await loadStoreSettings();
  const currency = settings.currency;
  const amount = Math.round(priced.total * 100);
  if (!Number.isFinite(amount) || amount <= 0) {
    return json({ error: 'Order total is not payable' }, 400);
  }

  const flittOrderId = order.flitt_order_id || order.order_number;
  const langHeader = String(body.lang ?? 'en').toLowerCase();
  const lang = langHeader.startsWith('ka') ? 'ka' : 'en';

  const requestParams: Record<string, unknown> = {
    order_id: flittOrderId,
    merchant_id: Number(FLITT_MERCHANT_ID),
    order_desc: `LesiKo order ${order.order_number}`,
    amount,
    currency,
    // Token in the return URL so confirmation still works after Flitt's full-page
    // redirect when sessionStorage is empty (in-app browsers, wiped storage).
    response_url: `${siteUrl}/order-confirmation?order=${order.id}&token=${encodeURIComponent(publicToken)}`,
    server_callback_url: `${SUPABASE_URL}/functions/v1/payments/callback`,
    sender_email: order.customer_email,
    lang,
  };
  requestParams.signature = await buildSignature(requestParams, FLITT_SECRET_KEY);

  await admin
    .from('orders')
    .update({
      flitt_order_id: flittOrderId,
      payment_status: 'pending',
    })
    .eq('id', orderId);

  let flittRes: Response;
  try {
    flittRes = await fetch(FLITT_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ request: requestParams }),
    });
  } catch {
    return json({ error: 'Could not reach Flitt' }, 502);
  }

  const flittJson = await flittRes.json().catch(() => null);
  const response = flittJson?.response ?? flittJson;
  if (!response || response.response_status !== 'success' || !response.token) {
    console.error('Flitt create-token failed', response);
    await alert('flitt_token_rejected', 'warning', 'Flitt rejected a payment token request', {
      orderId, orderNumber: order.order_number, errorCode: response?.error_code, errorMessage: response?.error_message,
    });
    return json({
      error: response?.error_message || 'Flitt rejected the payment token request',
      detail: response?.error_code,
    }, 502);
  }

  return json({
    token: response.token,
    orderId: order.id,
    orderNumber: order.order_number,
    amount,
    currency,
    total: priced.total,
    subtotal: priced.subtotal,
    discountAmount: priced.discountAmount,
    discountCode: priced.discountCode,
    shipping: priced.shipping,
    tax: priced.tax,
  });
};

const handleCallback = async (req: Request): Promise<Response> => {
  if (!FLITT_SECRET_KEY) {
    return json({ error: 'Flitt is not configured' }, 503);
  }

  const payload = await parseBody(req);
  if (!(await verifySignature(payload, FLITT_SECRET_KEY))) {
    console.error('Flitt callback signature mismatch', {
      order_id: payload.order_id,
      order_status: payload.order_status,
    });
    await alert('callback_signature_mismatch', 'critical',
      'A payment callback arrived with an invalid signature and was ignored',
      { flittOrderId: payload.order_id, orderStatus: payload.order_status });
    // Still 200 so Flitt does not hammer retries for forever — but we do not
    // mutate state. Operators can inspect logs.
    return new Response('invalid signature', { status: 200 });
  }

  const flittOrderId = String(payload.order_id ?? '');
  if (!flittOrderId) return new Response('ok', { status: 200 });

  const { data: order } = await admin
    .from('orders')
    .select('id, payment_status')
    .eq('flitt_order_id', flittOrderId)
    .maybeSingle();

  if (!order) {
    // Fallback: some early rows may only match on order_number.
    const { data: byNumber } = await admin
      .from('orders')
      .select('id, payment_status')
      .eq('order_number', flittOrderId)
      .maybeSingle();
    if (!byNumber) {
      // An order removed after its token was minted (test clean-up) still
      // expires at Flitt hours later; that is not worth waking anyone. Money
      // moving for an order we do not have is.
      if (String(payload.order_status ?? '') !== 'expired') {
        await alert('callback_unknown_order', 'warning',
          'A verified payment callback referenced an order that does not exist',
          { flittOrderId, orderStatus: payload.order_status, paymentId: payload.payment_id });
      }
      return new Response('ok', { status: 200 });
    }
    return applyCallback(byNumber.id, byNumber.payment_status, payload);
  }

  return applyCallback(order.id, order.payment_status, payload);
};

/** Best-effort stock decrement after Flitt marks the order paid. */
const decrementInventoryForOrder = async (orderId: string): Promise<void> => {
  const { data: items, error } = await admin
    .from('order_items')
    .select('product_id, variant_name, quantity')
    .eq('order_id', orderId);

  if (error || !items?.length) {
    if (error) console.error('inventory load failed', error);
    return;
  }

  for (const item of items) {
    if (!item.product_id) continue;
    const qty = Number(item.quantity) || 0;
    if (qty <= 0) continue;

    const { data: product, error: productError } = await admin
      .from('products')
      .select('id, inventory_quantity, variants')
      .eq('id', item.product_id)
      .maybeSingle();

    if (productError || !product) {
      if (productError) console.error('inventory product read failed', productError);
      continue;
    }

    let variants = Array.isArray(product.variants)
      ? product.variants.map((v: Record<string, unknown>) => ({ ...v }))
      : [];

    if (item.variant_name) {
      variants = variants.map((v: Record<string, unknown>) => {
        if (v?.name !== item.variant_name) return v;
        const key =
          v.inventoryQuantity != null
            ? 'inventoryQuantity'
            : v.inventory_quantity != null
            ? 'inventory_quantity'
            : null;
        if (!key) return v;
        const current = Number(v[key] ?? 0);
        if (!Number.isFinite(current)) return v;
        return { ...v, [key]: Math.max(0, current - qty) };
      });
    }

    const nextQty = Math.max(0, Number(product.inventory_quantity ?? 0) - qty);
    const { error: updateError } = await admin
      .from('products')
      .update({ inventory_quantity: nextQty, variants })
      .eq('id', product.id);

    if (updateError) {
      console.error('inventory decrement failed', updateError);
      await alert('inventory_decrement_failed', 'critical',
        `Stock was not reduced for a paid order line (${item.product_id})`,
        { orderId, productId: item.product_id, variant: item.variant_name, quantity: qty, error: updateError.message });
    }
  }
};

const recordPurchases = async (orderId: string) => {
  const { data: items, error } = await admin
    .from('order_items')
    .select('product_id, quantity')
    .eq('order_id', orderId);
  if (error) throw error;
  for (const item of items || []) {
    if (!item.product_id) continue;
    const { error: rpcError } = await admin.rpc('record_store_event', {
      p_event: 'purchase',
      p_session: `${orderId}:${item.product_id}`,
      p_product_id: item.product_id,
      p_count: Number(item.quantity) || 1,
    });
    if (rpcError) console.error('purchase analytics', rpcError.message);
  }
};

/** order_paid_confirmed in the shape Whisperr's core value reads: money in minor units. */
const sendOrderPaid = async (orderId: string, paymentId: string, gatewayOrderStatus: 'approved' | 'manual') => {
  const { data: order } = await admin
    .from('orders')
    .select('total, discount_amount, order_items (product_id, quantity, price)')
    .eq('id', orderId)
    .maybeSingle();
  if (!order) return;
  const { currency } = await loadStoreSettings();
  const discountMinor = Math.round(Number(order.discount_amount || 0) * 100);
  const items = (order.order_items || []).map((item: { product_id: string; quantity: number; price: number }) => ({
    product_id: item.product_id,
    quantity: Number(item.quantity) || 0,
    price_minor: Math.round(Number(item.price) * 100),
  }));
  trackOrder(orderId, (events) => events.orderPaidConfirmed({
    orderId,
    paymentId,
    gatewayOrderStatus,
    valueMinor: Math.round(Number(order.total) * 100),
    currency,
    items: JSON.stringify(items),
    isDiscounted: discountMinor > 0,
    discountMinor,
  }));
};

const bearer = (req: Request) =>
  (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();

const isAdmin = async (req: Request): Promise<boolean> => {
  const token = bearer(req);
  if (!token || token === ANON_KEY) return false;
  if (token === SERVICE_ROLE_KEY) return true;
  const userClient = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: userData } = await userClient.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) return false;
  const { data: profile } = await admin.from('profiles').select('role').eq('id', userId).maybeSingle();
  return profile?.role === 'admin';
};

/**
 * Staff set an order's payment status from Admin → Orders. The live store takes
 * payment outside Flitt (agreed over chat), so this is where most orders become
 * paid: the first move to paid reports order_paid_confirmed and ends the cart at
 * Recall, exactly once.
 */
const setPaymentStatus = async (req: Request): Promise<Response> => {
  if (!(await isAdmin(req))) return json({ error: 'Forbidden' }, 403);
  const body = await parseBody(req);
  const orderId = String(body.orderId ?? '');
  const paymentStatus = String(body.paymentStatus ?? '');
  if (!orderId || !['pending', 'paid', 'failed'].includes(paymentStatus)) {
    return json({ error: 'orderId and paymentStatus (pending, paid or failed) are required' }, 400);
  }

  if (paymentStatus !== 'paid') {
    const { error } = await admin.from('orders').update({ payment_status: paymentStatus }).eq('id', orderId);
    if (error) throw error;
    return json({ ok: true });
  }

  const { data: changed, error } = await admin
    .from('orders')
    .update({ payment_status: 'paid' })
    .eq('id', orderId)
    .neq('payment_status', 'paid')
    .select('id');
  if (error) throw error;
  if (changed?.length) {
    await sendOrderPaid(orderId, '', 'manual');
    EdgeRuntime.waitUntil(
      recall.endOrder(orderId).catch((err) => console.error('recall order.placed failed', err)),
    );
    try {
      await recordPurchases(orderId);
    } catch (err) {
      console.error('recordPurchases failed', err);
    }
  }
  return json({ ok: true });
};

const applyCallback = async (
  orderId: string,
  currentStatus: string,
  payload: Record<string, unknown>,
): Promise<Response> => {
  if (currentStatus === 'paid') return new Response('ok', { status: 200 });

  const orderStatusValue = String(payload.order_status ?? '');
  const paymentId = payload.payment_id != null ? String(payload.payment_id) : null;

  let paymentStatus: 'pending' | 'paid' | 'failed' = 'pending';
  if (orderStatusValue === 'approved') paymentStatus = 'paid';
  else if (orderStatusValue === 'declined' || orderStatusValue === 'expired') paymentStatus = 'failed';

  if (paymentStatus === 'pending') return new Response('ok', { status: 200 });

  const update: Record<string, unknown> = { payment_status: paymentStatus };
  if (paymentId) update.flitt_payment_id = paymentId;

  const { error: paymentUpdateError } = await admin.from('orders').update(update).eq('id', orderId);

  const { data: summary } = await admin
    .from('orders')
    .select('order_number, customer_email, total')
    .eq('id', orderId)
    .maybeSingle();

  if (paymentStatus === 'paid') {
    // Verified gateway approval, already written to the order row.
    if (!paymentUpdateError) {
      try {
        await sendOrderPaid(orderId, paymentId ?? '', 'approved');
      } catch (err) {
        console.error('order paid event failed', err);
      }
      EdgeRuntime.waitUntil(
        recall.endOrder(orderId).catch((err) => console.error('recall order.placed failed', err)),
      );
    }
    // Until email is wired up this is how the merchant learns a sale happened.
    await alert('order_paid', 'info',
      AUTO_DISPATCH_COURIER
        ? `Order ${summary?.order_number ?? orderId} paid — ${summary?.total ?? '?'} by ${summary?.customer_email ?? 'unknown'}`
        : `Order ${summary?.order_number ?? orderId} paid — ${summary?.total ?? '?'} by ${summary?.customer_email ?? 'unknown'}. Book the courier manually in QuickShipper.`,
      { orderId, orderNumber: summary?.order_number, total: summary?.total, email: summary?.customer_email, paymentId });
    try {
      await recordPurchases(orderId);
    } catch (err) {
      console.error('recordPurchases failed', err);
    }
    try {
      await decrementInventoryForOrder(orderId);
    } catch (err) {
      console.error('decrementInventoryForOrder failed', err);
      await alert('inventory_decrement_failed', 'critical',
        `Stock was not reduced for paid order ${summary?.order_number ?? orderId}`,
        { orderId, error: err instanceof Error ? err.message : String(err) });
    }
    if (AUTO_DISPATCH_COURIER) {
      try {
        const dispatched = await invokeDelivery('/dispatch', { orderId });
        if (dispatched.ok === false && dispatched.error) {
          console.error('delivery dispatch failed', dispatched);
        }
      } catch (err) {
        console.error('delivery dispatch failed', err);
        await alert('delivery_dispatch_failed', 'critical',
          `Could not book a courier for paid order ${summary?.order_number ?? orderId}`,
          { orderId, error: err instanceof Error ? err.message : String(err) });
      }
    }
  } else {
    await alert('payment_failed', 'info',
      `Payment ${orderStatusValue} for order ${summary?.order_number ?? orderId}`,
      { orderId, orderNumber: summary?.order_number, orderStatus: orderStatusValue, paymentId });
  }

  return new Response('ok', { status: 200 });
};

const ORDER_DETAIL_SELECT = `
  id, order_number, customer_name, customer_email, shipping_address,
  user_id, payment_status, status, subtotal, discount_code, discount_amount,
  shipping, tax, total, created_at,
  flitt_order_id, flitt_payment_id, shipping_quote, qs_order_id, qs_order_no,
  qs_status, qs_tracking_url, qs_dispatched_at, qs_webhook_at,
  order_items (id, product_id, product_name, variant_name, quantity, price, products (slug, images))
`;

const serializeOrder = (order: any) => ({
  id: order.id,
  orderNumber: order.order_number,
  customerName: order.customer_name,
  userId: order.user_id || undefined,
  shippingAddress: order.shipping_address,
  paymentStatus: order.payment_status,
  status: order.status,
  subtotal: Number(order.subtotal),
  discountCode: order.discount_code || undefined,
  discountAmount: Number(order.discount_amount || 0),
  shipping: Number(order.shipping),
  tax: Number(order.tax),
  total: Number(order.total),
  createdAt: order.created_at,
  flittOrderId: order.flitt_order_id,
  flittPaymentId: order.flitt_payment_id,
  shippingQuote: order.shipping_quote || undefined,
  qsOrderId: order.qs_order_id != null ? Number(order.qs_order_id) : undefined,
  qsOrderNo: order.qs_order_no || undefined,
  qsStatus: order.qs_status || undefined,
  qsTrackingUrl: order.qs_tracking_url || undefined,
  qsDispatchedAt: order.qs_dispatched_at || undefined,
  qsWebhookAt: order.qs_webhook_at || undefined,
  items: (order.order_items || []).map((item: any) => ({
    id: item.id,
    quantity: item.quantity,
    product: {
      id: item.product_id,
      name: item.product_name,
      slug: item.products?.slug,
      price: Number(item.price),
      images: Array.isArray(item.products?.images) ? item.products.images : [],
    },
    selectedVariant: item.variant_name ? { name: item.variant_name } : undefined,
  })),
});

const orderStatus = async (req: Request): Promise<Response> => {
  const body = await parseBody(req);
  const orderId = String(body.orderId ?? '');
  const publicToken = String(body.publicToken ?? '').trim();
  if (!orderId || !publicToken) {
    return json({ error: 'orderId and publicToken are required' }, 400);
  }

  const { data: order, error } = await admin
    .from('orders')
    .select(ORDER_DETAIL_SELECT)
    .eq('id', orderId)
    .eq('public_token', publicToken)
    .maybeSingle();

  // Same 404 for missing order and token mismatch — avoid UUID probing.
  if (error || !order) return json({ error: 'Order not found' }, 404);
  return json(serializeOrder(order));
};

/** One admin alert for a saved test checkout. Does not charge or reprice. */
const checkoutHold = async (req: Request): Promise<Response> => {
  const body = await parseBody(req);
  const orderId = String(body.orderId ?? '');
  const publicToken = String(body.publicToken ?? '').trim();
  if (!orderId || !publicToken) {
    return json({ error: 'orderId and publicToken are required' }, 400);
  }

  const { data: order, error } = await admin
    .from('orders')
    .select('id, order_number, customer_email, payment_status')
    .eq('id', orderId)
    .eq('public_token', publicToken)
    .maybeSingle();

  if (error || !order) return json({ error: 'Order not found' }, 404);

  const { data: existing } = await admin
    .from('ops_alerts')
    .select('id')
    .eq('kind', 'checkout_held')
    .contains('context', { orderId })
    .limit(1)
    .maybeSingle();

  if (!existing) {
    await alert(
      'checkout_held',
      'info',
      `Test checkout ${order.order_number} from ${order.customer_email}. Card was not charged — reach out.`,
      { orderId, orderNumber: order.order_number, email: order.customer_email },
    );
  }

  return json({ ok: true });
};

/**
 * Browser return from Flitt (wallet flows often POST without our query string).
 * Requires a valid Flitt signature, then returns the order UUID + public_token
 * so /api/return can redirect to confirmation.
 */
const returnResolve = async (req: Request): Promise<Response> => {
  if (!FLITT_SECRET_KEY) {
    return json({ error: 'Flitt is not configured on the server' }, 503);
  }
  const body = await parseBody(req);
  const flittOrderId = String(body.order_id ?? body.orderId ?? '').trim();
  if (!flittOrderId) {
    return json({ error: 'order_id is required' }, 400);
  }
  if (!(await verifySignature(body, FLITT_SECRET_KEY))) {
    await alert('return_signature_mismatch', 'warning',
      'A Flitt browser return arrived with an invalid signature',
      { flittOrderId });
    return json({ error: 'Invalid signature' }, 401);
  }

  const findOrder = async () => {
    const byFlitt = await admin
      .from('orders')
      .select('id, public_token')
      .eq('flitt_order_id', flittOrderId)
      .maybeSingle();
    if (byFlitt.data?.id) return byFlitt.data;
    const byNumber = await admin
      .from('orders')
      .select('id, public_token')
      .eq('order_number', flittOrderId)
      .maybeSingle();
    if (byNumber.data?.id) return byNumber.data;
    const byId = await admin
      .from('orders')
      .select('id, public_token')
      .eq('id', flittOrderId)
      .maybeSingle();
    return byId.data;
  };

  const order = await findOrder();
  if (!order?.id || !order.public_token) {
    return json({ error: 'Order not found' }, 404);
  }
  return json({ orderId: order.id, publicToken: order.public_token });
};

/** Public guest lookup: order number + checkout email (not UUID alone). */
const lookupOrder = async (req: Request): Promise<Response> => {
  const body = await parseBody(req);
  const orderNumber = String(body.orderNumber ?? '').trim();
  const email = String(body.email ?? '').trim().toLowerCase();
  if (!orderNumber || !email) {
    return json({ error: 'orderNumber and email are required' }, 400);
  }

  const { data: order, error } = await admin
    .from('orders')
    .select(ORDER_DETAIL_SELECT)
    .eq('order_number', orderNumber)
    .ilike('customer_email', email)
    .maybeSingle();

  if (error || !order) return json({ error: 'Order not found' }, 404);
  return json(serializeOrder(order));
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  const url = new URL(req.url);
  const route = url.pathname.replace(/^.*\/payments/, '') || '/';

  try {
    if (req.method === 'POST' && route.startsWith('/create-token')) {
      return await createToken(req);
    }
    if (req.method === 'POST' && route.startsWith('/callback')) {
      return await handleCallback(req);
    }
    if (req.method === 'POST' && route.startsWith('/order-status')) {
      return await orderStatus(req);
    }
    if (req.method === 'POST' && route.startsWith('/lookup')) {
      return await lookupOrder(req);
    }
    if (req.method === 'POST' && route.startsWith('/return-resolve')) {
      return await returnResolve(req);
    }
    if (req.method === 'POST' && route.startsWith('/checkout-hold')) {
      return await checkoutHold(req);
    }
    if (req.method === 'POST' && route.startsWith('/payment-status')) {
      return await setPaymentStatus(req);
    }

    return json({ error: 'Not found. Try /create-token, /callback, /order-status, /lookup, /return-resolve, /checkout-hold or /payment-status' }, 404);
  } catch (error) {
    console.error('payments function failed', error);
    return json({ error: error instanceof Error ? error.message : 'Unexpected error' }, 500);
  }
});
