
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Product, CartItem, ProductVariant } from '../types';
import { useToastStore } from './toast-store';
import { ProductService } from '../services/product-service';
import { calculateTotals, useSettingsStore } from './settings-store';
import i18n from '../i18n';
import { itemOf, track } from '../lib/analytics';
import { resolvePrice } from '../lib/pricing';
import { WhisperrEvents } from '../whisperr-events';

interface CartState {
  items: CartItem[];
  isOpen: boolean;
  /** Stable id of this cart for Whisperr; a new one starts once an order clears the cart. */
  cartId: string;
  /** Proves to the server that this browser owns the saved copy of the cart. */
  cartSecret: string;
  /** The open checkout of this cart, from the moment the shopper leaves the cart for checkout. */
  checkoutId: string | null;

  addItem: (
    product: Product,
    quantity?: number,
    variant?: ProductVariant,
    options?: { open?: boolean },
  ) => void;
  removeItem: (itemId: string) => void;
  updateQuantity: (itemId: string, quantity: number) => void;
  toggleCart: () => void;
  clearCart: () => void;
  /** The current checkout id, starting a checkout when none is open. */
  startCheckout: () => string;
  /** Pull live catalogue prices (incl. sale price) into persisted cart lines. */
  refreshPrices: () => Promise<void>;

  getTotalItems: () => number;
  getSubtotal: () => number;
}

/** The whole cart as Whisperr's cart_updated guide reads it. */
const cartSnapshot = (items: CartItem[]) => {
  const lines = items.map(item => ({
    product_id: item.product.id,
    variant_id: item.selectedVariant?.id ?? null,
    quantity: item.quantity,
    price_minor: Math.round(resolvePrice(item.product, item.selectedVariant).price * 100),
  }));
  return {
    items: JSON.stringify(lines),
    itemsCount: lines.reduce((sum, line) => sum + line.quantity, 0),
    valueMinor: lines.reduce((sum, line) => sum + line.price_minor * line.quantity, 0),
  };
};

/** Rebuilds this cart from its saved copy, on any device (pages/CartRestorePage.tsx). */
export const cartRestoreUrl = (cartId: string) =>
  typeof window === 'undefined' ? '' : `${window.location.origin}/cart/restore/${cartId}`;

/** The cart as it is now, for every Whisperr cart_updated event. */
export const cartWhisperrFields = () => {
  const { cartId, items } = useCartStore.getState();
  return {
    cartId,
    ...cartSnapshot(items),
    currency: useSettingsStore.getState().settings.currency || 'GEL',
    restoreUrl: cartRestoreUrl(cartId),
  };
};

/**
 * The shopper leaves the cart for checkout, from the cart page or the cart
 * drawer. Call only with a non-empty cart.
 */
export const reportCheckoutStarted = (hasEmail: boolean) => {
  const { items, getSubtotal, startCheckout } = useCartStore.getState();
  const checkoutId = startCheckout();
  const settings = useSettingsStore.getState().settings;
  const subtotal = getSubtotal();
  const { shipping, tax, total } = calculateTotals(subtotal, settings);
  const cart = cartWhisperrFields();
  WhisperrEvents.checkoutStarted({
    cartLineCount: items.length,
    productIds: items.map(line => line.product?.id ?? '').join(','),
    variantIds: items.map(line => line.selectedVariant?.id ?? '').join(','),
    subtotal,
    shipping,
    tax,
    total,
    currency: cart.currency,
    cartId: cart.cartId,
    items: cart.items,
    valueMinor: cart.valueMinor,
    hasEmail,
    platform: 'web',
    checkoutId,
    restoreUrl: cart.restoreUrl,
  });
};

const availableStock = (product: Product, variant?: ProductVariant | null): number => {
  if (variant && typeof variant.inventoryQuantity === 'number') {
    return Math.max(0, variant.inventoryQuantity);
  }
  return Math.max(0, product.inventoryQuantity ?? 0);
};

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      isOpen: false,
      cartId: crypto.randomUUID(),
      cartSecret: crypto.randomUUID(),
      checkoutId: null,

      addItem: (product, quantity = 1, variant, options) => {
        const existingItem = get().items.find((item) => {
           const sameProduct = item.product.id === product.id;
           const sameVariant = item.selectedVariant?.id === variant?.id;
           return sameProduct && sameVariant;
        });

        const addToast = useToastStore.getState().addToast;
        const max = availableStock(product, variant);
        const desired = (existingItem?.quantity || 0) + quantity;
        const openDrawer = options?.open !== false;

        if (max <= 0) {
          addToast(i18n.t('cart.outOfStockToast'));
          WhisperrEvents.addToCartBlockedByStock({
            productId: product.id,
            variantId: variant?.id ?? null,
            stockOutcome: 'out_of_stock',
            requestedQuantity: desired,
            availableInventory: max,
          });
          return;
        }

        const variantName = variant ? ` (${variant.name})` : '';
        const nextQty = Math.min(desired, max);

        if (existingItem) {
          set((state) => ({
            items: state.items.map((item) =>
              item.id === existingItem.id
                ? { ...item, quantity: nextQty }
                : item
            ),
            ...(openDrawer ? { isOpen: true } : {}),
          }));
        } else {
          set((state) => ({
            items: [...state.items, {
              id: crypto.randomUUID(),
              product,
              quantity: Math.min(quantity, max),
              selectedVariant: variant,
            }],
            ...(openDrawer ? { isOpen: true } : {}),
          }));
        }

        // No "added" toast: the drawer opens with the item at the top, and a
        // toast on top of the drawer only ever covered its checkout button.
        if (nextQty < desired) {
          addToast(i18n.t('cart.onlyInStock', { count: max, name: `${product.name}${variantName}` }));
          WhisperrEvents.addToCartBlockedByStock({
            productId: product.id,
            variantId: variant?.id ?? null,
            stockOutcome: 'quantity_capped',
            requestedQuantity: desired,
            availableInventory: max,
          });
        } else {
          const addedQty = nextQty - (existingItem?.quantity || 0);
          const currency = useSettingsStore.getState().settings.currency || 'GEL';
          track('add_to_cart', {
            currency,
            value: resolvePrice(product, variant).price * addedQty,
            items: [itemOf(product, variant, addedQty)],
          });
          WhisperrEvents.addToCart({
            productId: product.id,
            variantId: variant?.id ?? null,
            quantity: addedQty,
            value: resolvePrice(product, variant).price * addedQty,
            currency,
            cartId: get().cartId,
            ...cartSnapshot(get().items),
            restoreUrl: cartRestoreUrl(get().cartId),
          });
        }
      },

      removeItem: (itemId) => {
        const target = get().items.find((item) => item.id === itemId);
        set((state) => ({
          items: state.items.filter((item) => item.id !== itemId),
        }));
        if (!target) return;
        WhisperrEvents.cartItemRemoved({
          cartLineId: target.id,
          productId: target.product?.id ?? null,
          variantId: target.selectedVariant?.id ?? null,
          quantity: target.quantity,
          ...cartWhisperrFields(),
        });
      },

      updateQuantity: (itemId, quantity) => {
        if (quantity < 1) return;
        const target = get().items.find((item) => item.id === itemId);
        set((state) => ({
          items: state.items.map((item) => {
            if (item.id !== itemId) return item;
            const max = availableStock(item.product, item.selectedVariant);
            return { ...item, quantity: Math.min(quantity, Math.max(1, max || 1)) };
          }),
        }));
        if (!target) return;
        const available = availableStock(target.product, target.selectedVariant);
        WhisperrEvents.cartItemQuantityChanged({
          cartItemId: target.id,
          productId: target.product.id,
          variantId: target.selectedVariant?.id ?? null,
          requestedQuantity: quantity,
          storedQuantity: Math.min(quantity, Math.max(1, available || 1)),
          availableQuantity: available,
          ...cartWhisperrFields(),
        });
      },

      toggleCart: () => set((state) => ({ isOpen: !state.isOpen })),

      clearCart: () => set({
        items: [],
        cartId: crypto.randomUUID(),
        cartSecret: crypto.randomUUID(),
        checkoutId: null,
      }),

      startCheckout: () => {
        const open = get().checkoutId;
        if (open) return open;
        const checkoutId = crypto.randomUUID();
        set({ checkoutId });
        return checkoutId;
      },

      refreshPrices: async () => {
        const { items } = get();
        if (items.length === 0) return;

        const products = await ProductService.getProductsByIds(
          items.map((item) => item.product.id),
        );
        if (products.length === 0) return;

        const byId = new Map(products.map((p) => [p.id, p]));

        set({
          items: items.map((item) => {
            const live = byId.get(item.product.id);
            if (!live) return item;

            let selectedVariant = item.selectedVariant;
            if (selectedVariant) {
              const match =
                live.variants?.find((v) => v.id && v.id === selectedVariant!.id) ||
                live.variants?.find((v) => v.name === selectedVariant!.name);
              if (match) {
                selectedVariant = { ...selectedVariant, ...match };
              }
            }

            const max = availableStock(live, selectedVariant);
            const quantity = max > 0 ? Math.min(item.quantity, max) : item.quantity;

            return {
              ...item,
              product: {
                ...item.product,
                ...live,
                // Keep the cart's product object shape while overwriting price fields.
                price: live.price,
                compareAtPrice: live.compareAtPrice,
                inventoryQuantity: live.inventoryQuantity,
                variants: live.variants,
              },
              selectedVariant,
              quantity,
            };
          }),
        });
      },

      getTotalItems: () => {
        const { items } = get();
        return items.reduce((total, item) => total + item.quantity, 0);
      },

      getSubtotal: () => {
        const { items } = get();
        return items.reduce((total, item) => {
            const price = resolvePrice(item.product, item.selectedVariant).price;
            return total + (price * item.quantity);
        }, 0);
      },
    }),
    {
      name: 'lesiko-cart-storage',
      // Only the lines. `isOpen` used to persist too, so a drawer left open
      // reopened itself on the next visit before anything was clicked.
      partialize: (state) => ({
        items: state.items,
        cartId: state.cartId,
        cartSecret: state.cartSecret,
        checkoutId: state.checkoutId,
      }),
    }
  )
);
