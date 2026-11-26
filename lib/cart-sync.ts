import { useCartStore } from '../store/cart-store';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './supabase';

const SAVE_DELAY_MS = 800;

const cartUrl = (path: 'save' | 'restore') => `${SUPABASE_URL}/functions/v1/analytics/cart/${path}`;

const headers = () => ({
  'Content-Type': 'application/json',
  apikey: SUPABASE_PUBLISHABLE_KEY,
  Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
});

let timer: ReturnType<typeof setTimeout> | null = null;
let lastSaved = '';

const save = () => {
  timer = null;
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return;
  const { cartId, cartSecret, checkoutId, items } = useCartStore.getState();
  const lines = items.map(item => ({
    productId: item.product.id,
    variantId: item.selectedVariant?.id ?? null,
    quantity: item.quantity,
  }));
  const key = JSON.stringify([cartId, checkoutId, lines]);
  // An empty cart is saved only once it held something in this session.
  if (key === lastSaved || (!lines.length && !lastSaved)) return;
  lastSaved = key;
  fetch(cartUrl('save'), {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ cartId, secret: cartSecret, checkoutId, items: lines }),
    keepalive: true,
  }).then((res) => {
    if (!res.ok) lastSaved = '';
  }).catch(() => {
    lastSaved = '';
  });
};

/** Keeps the server's copy of the cart current, so its restore link rebuilds it. */
export const startCartSync = () => {
  if (typeof window === 'undefined') return;
  useCartStore.subscribe(() => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(save, SAVE_DELAY_MS);
  });
  window.addEventListener('pagehide', () => {
    if (!timer) return;
    clearTimeout(timer);
    save();
  });
  timer = setTimeout(save, SAVE_DELAY_MS);
};

export type SavedCartLine = { product_id: string; variant_id: string | null; quantity: number };

/** The saved lines of a cart, or null when there is no such cart. */
export const fetchSavedCart = async (cartId: string): Promise<SavedCartLine[] | null> => {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return null;
  try {
    const res = await fetch(cartUrl('restore'), {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ cartId }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data?.items) ? data.items : null;
  } catch {
    return null;
  }
};
