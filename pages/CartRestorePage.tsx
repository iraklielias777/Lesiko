import React, { useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SEO } from '../components/seo/SEO';
import { fetchSavedCart } from '../lib/cart-sync';
import { rebuildCartLines } from '../lib/cart-restore';
import { useCartStore } from '../store/cart-store';

/** A cart reminder's link: puts that cart's lines back in the bag, on any device. */
export const CartRestorePage = () => {
  const { cartId = '' } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    (async () => {
      const local = useCartStore.getState();
      if (cartId === local.cartId) {
        navigate('/cart', { replace: true });
        return;
      }
      const saved = await fetchSavedCart(cartId);
      const restored = saved
        ? await rebuildCartLines(saved.map(line => ({
            productId: line.product_id,
            variantId: line.variant_id,
            quantity: line.quantity,
          })))
        : [];
      if (restored.length > 0) {
        const current = useCartStore.getState().items;
        const missing = restored.filter(line => !current.some(item =>
          item.product.id === line.product.id && item.selectedVariant?.id === line.selectedVariant?.id));
        useCartStore.setState({ items: [...current, ...missing] });
      }
      navigate('/cart', { replace: true });
    })();
  }, [cartId, navigate]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center text-gray-500">
      <SEO title={t('cart.title')} noindex />
      <Loader2 className="w-5 h-5 animate-spin mr-2" aria-hidden="true" />
      {t('checkout.restoringCart')}
    </div>
  );
};
