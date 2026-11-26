import React, { useEffect, useRef } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SEO } from '../components/seo/SEO';
import { RecallCheckout } from '../lib/recall-checkout';
import { ProductService } from '../services/product-service';
import { useCartStore, cartWhisperrFields } from '../store/cart-store';
import { WhisperrEvents } from '../whisperr-events';
import type { CartItem } from '../types';

/** The link Recall sends a shopper: puts that checkout's lines back in the bag. */
export const CheckoutRestorePage = () => {
  const { checkoutId = '' } = useParams();
  const { search } = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    (async () => {
      const token = new URLSearchParams(search).get('recall_token');
      const restored = await RecallCheckout.restore(checkoutId, token);
      if (!restored || restored.placed || restored.items.length === 0) {
        navigate('/cart', { replace: true });
        return;
      }

      const products = await ProductService.getProductsByIds(restored.items.map(line => line.productId));
      const byId = new Map(products.map(p => [p.id, p]));
      const items: CartItem[] = [];
      for (const line of restored.items) {
        const product = byId.get(line.productId);
        if (!product) continue;
        const variant = line.variantName
          ? product.variants?.find(v => v.name === line.variantName)
          : undefined;
        const stock = variant && typeof variant.inventoryQuantity === 'number'
          ? variant.inventoryQuantity
          : product.inventoryQuantity ?? 0;
        if (stock <= 0) continue;
        items.push({
          id: crypto.randomUUID(),
          product,
          quantity: Math.min(line.quantity, stock),
          selectedVariant: variant,
        });
      }

      if (items.length === 0) {
        navigate('/cart', { replace: true });
        return;
      }
      useCartStore.setState({ items });
      const cart = cartWhisperrFields();
      WhisperrEvents.checkoutRestored({
        checkoutId,
        restoredLineCount: items.length,
        unavailableLineCount: restored.items.length - items.length,
        cartId: cart.cartId,
        items: cart.items,
        itemsCount: cart.itemsCount,
        valueMinor: cart.valueMinor,
        currency: cart.currency,
      });
      navigate('/checkout', { replace: true });
    })();
  }, [checkoutId, search, navigate]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center text-gray-500">
      <SEO title={t('common.checkout')} noindex />
      <Loader2 className="w-5 h-5 animate-spin mr-2" aria-hidden="true" />
      {t('checkout.restoringCart')}
    </div>
  );
};
