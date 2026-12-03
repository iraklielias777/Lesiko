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

/** Same rule as the server: only a Georgian mobile can be called. */
const georgianMobile = (raw: string): string | null => {
  let digits = raw.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) digits = digits.slice(1);
  else if (digits.startsWith('00')) digits = digits.slice(2);
  digits = digits.replace(/\D/g, '');
  if (digits.startsWith('995')) digits = digits.slice(3);
  if (digits.startsWith('0')) digits = digits.slice(1);
  return /^5\d{8}$/.test(digits) ? `+995${digits}` : null;
};

type PendingForm = { address: Address; consent: boolean; items: CartItem[] };

let pendingForm: PendingForm | null = null;
let formTimer: number | undefined;
let lastFormKey = '';

const formKey = (address: Address, consent: boolean, items: CartItem[]) =>
  JSON.stringify({
    phone: georgianMobile(address.phone) ?? '',
    name: address.firstName.trim(),
    email: address.email.trim().toLowerCase(),
    consent,
    cart: cartKey(items),
  });

const postForm = (form: PendingForm) => {
  const key = formKey(form.address, form.consent, form.items);
  if (key === lastFormKey) return;
  lastFormKey = key;
  void post<EventResponse>('/event', {
    checkoutId: read(localStorage, CHECKOUT_KEY),
    phone: form.address.phone,
    firstName: form.address.firstName,
    email: form.address.email,
    consent: form.consent,
    language: i18n.language,
    items: linesOf(form.items),
    recallToken: read(sessionStorage, TOKEN_KEY),
  }).then(response => {
    if (!response) lastFormKey = '';
    remember(response);
  });
};

const flushForm = () => {
  window.clearTimeout(formTimer);
  formTimer = undefined;
  const form = pendingForm;
  pendingForm = null;
  if (!form) return;
  postForm(form);
};

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    if (pendingForm) flushForm();
  });
}

export const RecallCheckout = {
  checkoutId: () => read(localStorage, CHECKOUT_KEY),

  /**
   * A phone and the call box, before the shopper finishes shipping. A new
   * checkout is sent only when the box is ticked and the phone can be called.
   * Once one is open, unticking the box or editing the contact updates it, so a
   * withdrawn yes is not left as consent. The save waits briefly, and runs at
   * once if the page closes first.
   */
  scheduleForm(address: Address, consent: boolean, items: CartItem[]) {
    const phone = georgianMobile(address.phone);
    const open = !!read(localStorage, CHECKOUT_KEY);
    if (items.length === 0 || !phone || (!open && !consent)) {
      pendingForm = null;
      window.clearTimeout(formTimer);
      formTimer = undefined;
      return;
    }
    if (formKey(address, consent, items) === lastFormKey) {
      pendingForm = null;
      window.clearTimeout(formTimer);
      formTimer = undefined;
      return;
    }
    pendingForm = { address, consent, items };
    window.clearTimeout(formTimer);
    formTimer = window.setTimeout(flushForm, CART_SYNC_DELAY_MS);
  },

  /** The checkout form saved a phone: checkout.started, or checkout.updated if it changed. */
  saveForm(address: Address, consent: boolean, items: CartItem[]) {
    pendingForm = null;
    window.clearTimeout(formTimer);
    formTimer = undefined;
    if (items.length === 0) return;
    postForm({ address, consent, items });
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
