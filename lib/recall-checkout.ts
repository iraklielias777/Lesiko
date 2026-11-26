import type { Address, CartItem } from '../types';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './supabase';
import { useCartStore } from '../store/cart-store';
import i18n from '../i18n';

/**
 * Abandoned-checkout handoff to Whisperr Recall. The browser only reports what
 * the shopper typed and which lines are in the bag; the recall-checkout edge
 * function prices the cart, signs the webhook and sends it. Nothing here ever
 * waits on Recall or surfaces its failures to the shopper.
 */

const CHECKOUT_KEY = 'lesiko_recall_checkout';
const TOKEN_KEY = 'lesiko_recall_token';
const CART_SYNC_DELAY_MS = 1500;

type Line = { productId: string; variantName: string | null; quantity: number };
type EventResponse = { checkoutId?: string | null; ended?: boolean };
type RestoreResponse = { checkoutId: string; placed: boolean; items: Line[] };

const endpoint = (path: string) => `${SUPABASE_URL}/functions/v1/recall-checkout${path}`;

const post = async <T,>(path: string, body: Record<string, unknown>): Promise<T | null> => {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return null;
  try {
    const res = await fetch(endpoint(path), {
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
};

const read = (storage: Storage, key: string) => {
  try { return storage.getItem(key); } catch { return null; }
};
const write = (storage: Storage, key: string, value: string | null) => {
  try {
    if (value) storage.setItem(key, value);
    else storage.removeItem(key);
  } catch { /* private mode */ }
};

const linesOf = (items: CartItem[]): Line[] =>
  items.map(item => ({
    productId: item.product.id,
    variantName: item.selectedVariant?.name ?? null,
    quantity: item.quantity,
  }));

const cartKey = (items: CartItem[]) =>
  linesOf(items).map(l => `${l.productId}:${l.variantName ?? ''}:${l.quantity}`).sort().join('|');

const remember = (response: EventResponse | null) => {
  if (!response) return;
  if (response.ended) write(localStorage, CHECKOUT_KEY, null);
  else if (response.checkoutId) write(localStorage, CHECKOUT_KEY, response.checkoutId);
};

export const RecallCheckout = {
  checkoutId: () => read(localStorage, CHECKOUT_KEY),

  /** The checkout form saved a phone: checkout.started, or checkout.updated if it changed. */
  saveForm(address: Address, consent: boolean, items: CartItem[]) {
    if (items.length === 0) return;
    void post<EventResponse>('/event', {
      checkoutId: RecallCheckout.checkoutId(),
      phone: address.phone,
      firstName: address.firstName,
      email: address.email,
      consent,
      language: i18n.language,
      items: linesOf(items),
      recallToken: read(sessionStorage, TOKEN_KEY),
    }).then(remember);
  },

  /** The pending order this checkout became, so payment can end the cart at Recall. */
  linkOrder(orderId: string, publicToken: string) {
    const checkoutId = RecallCheckout.checkoutId();
    if (!checkoutId || !publicToken) return;
    void post('/link', { checkoutId, orderId, publicToken });
  },

  /** A chat request is a placed order: Recall must not call about this cart. */
  orderRequested(orderId: string, publicToken: string) {
    const checkoutId = RecallCheckout.checkoutId();
    if (!checkoutId || !publicToken) return;
    void post<{ ok?: boolean }>('/link', { checkoutId, orderId, publicToken, requested: true }).then(result => {
      if (result?.ok && RecallCheckout.checkoutId() === checkoutId) write(localStorage, CHECKOUT_KEY, null);
    });
  },

  /** Cart lines for the link Recall sends back; keeps the token it carried. */
  async restore(checkoutId: string, recallToken: string | null): Promise<RestoreResponse | null> {
    if (recallToken) write(sessionStorage, TOKEN_KEY, recallToken);
    const result = await post<RestoreResponse>('/restore', { checkoutId, recallToken });
    if (result && !result.placed) write(localStorage, CHECKOUT_KEY, result.checkoutId);
    return result;
  },

  /** Keeps a ?recall_token from any landing URL for the rest of the visit. */
  captureToken(search: string) {
    const token = new URLSearchParams(search).get('recall_token');
    if (token) write(sessionStorage, TOKEN_KEY, token);
  },
};

let cartSyncStarted = false;

/** After the form has saved a phone, every cart change sends checkout.updated. */
export const startRecallCartSync = () => {
  if (cartSyncStarted || typeof window === 'undefined') return;
  cartSyncStarted = true;
  let timer: number | undefined;
  let lastKey = cartKey(useCartStore.getState().items);

  useCartStore.subscribe(state => {
    const key = cartKey(state.items);
    if (key === lastKey) return;
    lastKey = key;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      const checkoutId = RecallCheckout.checkoutId();
      const items = useCartStore.getState().items;
      if (!checkoutId || items.length === 0) return;
      void post<EventResponse>('/event', {
        checkoutId,
        language: i18n.language,
        items: linesOf(items),
        recallToken: read(sessionStorage, TOKEN_KEY),
      }).then(remember);
    }, CART_SYNC_DELAY_MS);
  });
};
