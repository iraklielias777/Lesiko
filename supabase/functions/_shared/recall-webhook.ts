import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2';

export type RecallEventType = 'checkout.started' | 'checkout.updated' | 'order.placed';

export type RecallEvent = {
  event_id: string;
  type: RecallEventType;
  occurred_at: string;
  cart: Record<string, unknown>;
  customer: Record<string, unknown>;
};

export type DeliveryResult = {
  eventId: string;
  status: 'sent' | 'failed' | 'pending' | 'skipped';
  responseStatus?: number;
  responseBody?: string;
};

type OutboxRow = {
  event_id: string;
  type: string;
  body: string;
  status: string;
  attempts: number;
};

type FetchLike = (url: string, init: {
  method: string;
  headers: Record<string, string>;
  body: string;
  signal?: AbortSignal;
}) => Promise<{ status: number; text(): Promise<string> }>;

type Options = {
  admin: SupabaseClient;
  url: string | undefined;
  secret: string | undefined;
  waitUntil: (task: Promise<unknown>) => void;
  fetch?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
};

const TRIES_PER_RUN = 3;
const BACKOFF_MS = [2_000, 8_000];
const MAX_ATTEMPTS = 12;
const REQUEST_TIMEOUT_MS = 10_000;

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** Hex HMAC-SHA256 of `${timestamp}.${body}`, keyed with the webhook secret. */
export const signRecallBody = async (secret: string, timestamp: string, body: string): Promise<string> => {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${timestamp}.${body}`));
  return toHex(new Uint8Array(mac));
};

/** ISO 8601 with an explicit offset rather than the `Z` shorthand. */
export const occurredAt = (date = new Date()) => date.toISOString().replace('Z', '+00:00');

/** Georgian mobile numbers only, as +9955XXXXXXXX. Anything else is not callable. */
export const normalizeGeorgianMobile = (raw: unknown): string | null => {
  if (typeof raw !== 'string') return null;
  let digits = raw.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) digits = digits.slice(1);
  else if (digits.startsWith('00')) digits = digits.slice(2);
  digits = digits.replace(/\D/g, '');
  if (digits.startsWith('995')) digits = digits.slice(3);
  if (digits.startsWith('0')) digits = digits.slice(1);
  return /^5\d{8}$/.test(digits) ? `+995${digits}` : null;
};

/**
 * Outbox-backed sender. An event is written to recall_events first and then
 * delivered in the background, so the shopper's request never waits on Recall.
 * Every attempt is re-signed with a fresh timestamp (Recall rejects requests
 * older than five minutes) over the exact stored body, and keeps its event_id.
 * Rejections that will never succeed (401, 422, other 4xx) stop immediately and
 * raise an operator alert; network errors and 5xx back off and are picked up by
 * the next drain.
 */
export function createRecallWebhook(options: Options) {
  const url = options.url?.trim() ?? '';
  const secret = options.secret?.trim() ?? '';
  const configured = Boolean(url && secret);
  const doFetch: FetchLike = options.fetch ?? ((u, init) => fetch(u, init));
  const sleep = options.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const now = options.now ?? (() => Date.now());
  const { admin } = options;
  let warnedUnconfigured = false;

  const alert = async (message: string, context: Record<string, unknown>) => {
    console.error(`[recall] ${message}`, context);
    const { error } = await admin.from('ops_alerts').insert({
      kind: 'recall_webhook_failed',
      severity: 'warning',
      message,
      context,
    });
    if (error) console.error('[recall] ops_alerts insert failed', error.message);
  };

  const attempt = async (row: OutboxRow) => {
    const timestamp = String(Math.floor(now() / 1000));
    const signature = await signRecallBody(secret, timestamp, row.body);
    try {
      const res = await doFetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-recall-secret': secret,
          'x-recall-timestamp': timestamp,
          'x-recall-signature': signature,
        },
        body: row.body,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      const text = (await res.text().catch(() => '')).slice(0, 4000);
      return { status: res.status, body: text, error: null as string | null };
    } catch (err) {
      return { status: 0, body: '', error: err instanceof Error ? err.message : String(err) };
    }
  };

  const deliver = async (eventId: string): Promise<DeliveryResult> => {
    if (!configured) {
      if (!warnedUnconfigured) {
        console.warn('[recall] RECALL_WEBHOOK_URL / RECALL_WEBHOOK_SECRET are not set; events stay queued.');
        warnedUnconfigured = true;
      }
      return { eventId, status: 'skipped' };
    }

    const { data: row, error } = await admin
      .from('recall_events')
      .select('event_id, type, body, status, attempts')
      .eq('event_id', eventId)
      .maybeSingle();
    if (error || !row) {
      console.error('[recall] outbox row missing', eventId, error?.message);
      return { eventId, status: 'skipped' };
    }
    if (row.status !== 'pending') return { eventId, status: row.status as DeliveryResult['status'] };

    let attempts = Number(row.attempts) || 0;
    let last = { status: 0, body: '', error: null as string | null };

    for (let i = 0; i < TRIES_PER_RUN; i++) {
      last = await attempt(row as OutboxRow);
      attempts += 1;

      if (last.status >= 200 && last.status < 300) {
        await admin.from('recall_events').update({
          status: 'sent',
          attempts,
          response_status: last.status,
          response_body: last.body,
          last_error: null,
          sent_at: new Date(now()).toISOString(),
        }).eq('event_id', eventId);
        return { eventId, status: 'sent', responseStatus: last.status, responseBody: last.body };
      }

      const retryable = last.status === 0 || last.status >= 500 || last.status === 408 || last.status === 429;
      if (!retryable) {
        await admin.from('recall_events').update({
          status: 'failed',
          attempts,
          response_status: last.status,
          response_body: last.body,
          last_error: `HTTP ${last.status}`,
        }).eq('event_id', eventId);
        await alert(`Recall rejected ${row.type} (${last.status})`, {
          eventId, type: row.type, status: last.status, response: last.body,
        });
        return { eventId, status: 'failed', responseStatus: last.status, responseBody: last.body };
      }

      if (i < TRIES_PER_RUN - 1) await sleep(BACKOFF_MS[i] ?? BACKOFF_MS[BACKOFF_MS.length - 1]);
    }

    const exhausted = attempts >= MAX_ATTEMPTS;
    const delayMinutes = Math.min(60, 2 ** Math.min(attempts, 6));
    await admin.from('recall_events').update({
      status: exhausted ? 'failed' : 'pending',
      attempts,
      response_status: last.status || null,
      response_body: last.body || null,
      last_error: last.error ?? `HTTP ${last.status}`,
      next_attempt_at: new Date(now() + delayMinutes * 60_000).toISOString(),
    }).eq('event_id', eventId);
    if (exhausted) {
      await alert(`Recall ${row.type} undeliverable after ${attempts} attempts`, {
        eventId, type: row.type, status: last.status, error: last.error, response: last.body,
      });
    } else {
      console.error('[recall] delivery failed, will retry', { eventId, attempts, status: last.status, error: last.error });
    }
    return { eventId, status: exhausted ? 'failed' : 'pending', responseStatus: last.status, responseBody: last.body };
  };

  /** Writes the event to the outbox. Returns once it is stored, not sent. */
  const store = async (event: RecallEvent, checkoutId: string | null): Promise<boolean> => {
    const { error } = await admin.from('recall_events').upsert({
      event_id: event.event_id,
      checkout_id: checkoutId,
      type: event.type,
      body: JSON.stringify(event),
      // The immediate background send owns the first run; a drain only takes
      // it over if that run never finished.
      next_attempt_at: new Date(now() + 2 * 60_000).toISOString(),
    }, { onConflict: 'event_id', ignoreDuplicates: true });
    if (error) {
      console.error('[recall] outbox insert failed', event.event_id, error.message);
      return false;
    }
    return true;
  };

  /** Store, then deliver in the background. */
  const enqueue = async (event: RecallEvent, checkoutId: string | null): Promise<void> => {
    if (await store(event, checkoutId)) options.waitUntil(deliver(event.event_id));
  };

  /** Retry a few events whose back-off has elapsed. Runs in the background. */
  const drain = (limit = 5): void => {
    if (!configured) return;
    options.waitUntil((async () => {
      const { data, error } = await admin
        .from('recall_events')
        .select('event_id')
        .eq('status', 'pending')
        .lte('next_attempt_at', new Date(now()).toISOString())
        .order('next_attempt_at', { ascending: true })
        .limit(limit);
      if (error) {
        console.error('[recall] drain query failed', error.message);
        return;
      }
      for (const row of data || []) await deliver(row.event_id);
    })());
  };

  /**
   * The cart became an order (a chat request or a confirmed payment), so nobody
   * is called about it. The checkout linked to the order is ended, and so is any
   * open checkout for the same phone in the last two weeks, since that is the
   * same shopper. Running it again for the same order re-sends nothing: the
   * event_id is stable and the outbox ignores duplicates.
   */
  const endOrder = async (orderId: string): Promise<void> => {
    const { data: order } = await admin
      .from('orders')
      .select('id, order_number, shipping_address')
      .eq('id', orderId)
      .maybeSingle();
    if (!order) return;

    const columns = 'id, phone, recall_token, updated_at';
    const orderPhone = normalizeGeorgianMobile(String(order.shipping_address?.phone ?? ''));
    const { data: linked } = await admin
      .from('recall_checkouts')
      .select(columns)
      .eq('order_id', orderId);
    const { data: samePhone } = orderPhone
      ? await admin
        .from('recall_checkouts')
        .select(columns)
        .eq('phone', orderPhone)
        .eq('status', 'open')
        .gte('updated_at', new Date(now() - 14 * 24 * 60 * 60_000).toISOString())
      : { data: [] };

    const checkouts = new Map<string, { id: string; phone: string; recall_token: string | null; updated_at: string }>();
    for (const row of [...(linked || []), ...(samePhone || [])]) checkouts.set(row.id, row);
    const ordered = [...checkouts.values()]
      .sort((a, b) => Number(new Date(b.updated_at)) - Number(new Date(a.updated_at)));

    for (const [index, checkout] of ordered.entries()) {
      await admin
        .from('recall_checkouts')
        .update({ status: 'placed', order_id: orderId, order_number: order.order_number, updated_at: new Date(now()).toISOString() })
        .eq('id', checkout.id);
      const cart: Record<string, unknown> = {
        external_id: checkout.id,
        order_reference: order.order_number,
      };
      if (checkout.recall_token) cart.recall_token = checkout.recall_token;
      await enqueue({
        event_id: index === 0 ? `lesiko-order-${orderId}` : `lesiko-order-${orderId}-${checkout.id}`,
        type: 'order.placed',
        occurred_at: occurredAt(),
        cart,
        customer: { phone: checkout.phone },
      }, checkout.id);
    }
    drain();
  };

  return { configured, store, enqueue, deliver, drain, endOrder };
}
