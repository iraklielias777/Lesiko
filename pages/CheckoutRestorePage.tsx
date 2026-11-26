import React, { useEffect, useRef } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SEO } from '../components/seo/SEO';
import { RecallCheckout } from '../lib/recall-checkout';
import { rebuildCartLines } from '../lib/cart-restore';
import { useCartStore, cartWhisperrFields } from '../store/cart-store';
import { WhisperrEvents } from '../whisperr-events';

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

      const items = await rebuildCartLines(restored.items);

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
        restoreUrl: cart.restoreUrl,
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
