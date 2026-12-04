import { ProductService } from '../services/product-service';
import { useCartStore } from '../store/cart-store';
import type { Product, ProductVariant } from '../types';

type CartRequest = {
  productId?: string;
  variantId?: string | null;
  sku?: string | null;
  url?: string;
  quantity?: number;
  conversationId?: string;
};

type CartResult = {
  ok: boolean;
  reason?: 'out_of_stock' | 'needs_options' | 'not_found' | 'error';
  message?: string;
  count?: number;
  total?: number;
  currency?: string;
  cartUrl?: string;
  checkoutUrl?: string;
};

const CONVERSATION_KEY = 'lesiko_recall_conversation';

const enqueue = (name: string, payload: unknown) => {
  const recall = (window.Recall = window.Recall || { q: [] });
  recall.q = recall.q || [];
  recall.q.push([name, payload]);
};

const SITE = 'https://www.lesiko.ge';

const summary = () => {
  const { getTotalItems, getSubtotal } = useCartStore.getState();
  return {
    count: getTotalItems(),
    total: Math.round(getSubtotal() * 100) / 100,
    currency: 'GEL',
    cartUrl: `${SITE}/cart`,
    checkoutUrl: `${SITE}/checkout`,
  };
};

const slugFromUrl = (url?: string) => {
  if (!url) return null;
  try {
    const path = new URL(url, window.location.origin).pathname;
    const match = path.match(/\/product\/([^/]+)/);
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
};

const stockOf = (product: Product, variant?: ProductVariant | null) => {
  if (variant && typeof variant.inventoryQuantity === 'number') {
    return Math.max(0, variant.inventoryQuantity);
  }
  return Math.max(0, product.inventoryQuantity ?? 0);
};

const findProduct = async (item: CartRequest): Promise<Product | undefined> => {
  if (item.productId) {
    const [byId] = await ProductService.getProductsByIds([item.productId]);
    if (byId) return byId;
  }
  if (item.sku) {
    const bySku = await ProductService.getProductByVariantSku(item.sku);
    if (bySku) return bySku;
  }
  const slug = slugFromUrl(item.url);
  return slug ? ProductService.getProductBySlug(slug) : undefined;
};

const chooseVariant = (product: Product, item: CartRequest): ProductVariant | null | 'needs_options' => {
  const variants = product.variants ?? [];
  if (variants.length === 0) return null;
  const byId = item.variantId ? variants.find(v => v.id === item.variantId) : undefined;
  if (byId) return byId;
  const bySku = item.sku ? variants.find(v => v.sku === item.sku) : undefined;
  if (bySku) return bySku;
  if (variants.length === 1) return variants[0];
  return 'needs_options';
};

const addFromChat = async (item: CartRequest): Promise<CartResult> => {
  try {
    const product = await findProduct(item);
    if (!product) return { ok: false, reason: 'not_found' };
    const variant = chooseVariant(product, item);
    if (variant === 'needs_options') return { ok: false, reason: 'needs_options' };
    const quantity = Math.max(1, Math.round(Number(item.quantity) || 1));
    if (stockOf(product, variant) <= 0) return { ok: false, reason: 'out_of_stock' };
    if (item.conversationId) {
      try { sessionStorage.setItem(CONVERSATION_KEY, item.conversationId); } catch { /* ignore */ }
    }
    useCartStore.getState().addItem(product, quantity, variant ?? undefined);
    return { ok: true, ...summary() };
  } catch {
    return { ok: false, reason: 'error' };
  }
};

export const recallCartHandler = {
  add: addFromChat,
  open: () => { useCartStore.setState({ isOpen: true }); },
  checkout: () => { window.location.assign('/checkout'); },
};

let registered = false;

/** The chat's Add to cart, cart drawer and checkout, using this site's cart. */
export const registerRecallCart = () => {
  if (registered || typeof window === 'undefined') return;
  registered = true;

  enqueue('cart', recallCartHandler);

  let last = '';
  useCartStore.subscribe(() => {
    const next = summary();
    const key = `${next.count}:${next.total}:${next.currency}`;
    if (key === last) return;
    last = key;
    enqueue('cartChanged', { count: next.count, total: next.total, currency: next.currency });
  });
};

export const recallCartSummary = summary;
