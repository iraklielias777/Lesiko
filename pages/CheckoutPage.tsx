
import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CreditCard, Loader2 } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';
import { useCartStore } from '../store/cart-store';
import { useAuthStore } from '../store/auth-store';
import { useSettingsStore, calculateTotals } from '../store/settings-store';
import { Button } from '../components/ui/Button';
import { OrderSummary } from '../components/checkout/OrderSummary';
import { cartCheckoutFingerprint, PaymentService } from '../services/payment-service';
import { AddressService } from '../services/address-service';
import { AuthService } from '../services/auth-service';
import { DeliveryService } from '../services/delivery-service';
import { Address, Order, SavedAddress } from '../types';
import { SEO } from '../components/seo/SEO';
import { useFormatPrice } from '../lib/format';
import { splitWordmark } from '../lib/wordmark';
import { itemsOfCart, track } from '../lib/analytics';
import { WhisperrEvents } from '../whisperr-events';
import { RecallCheckout } from '../lib/recall-checkout';
import { useWhisperr } from '@whisperr/react';
import { identifyGuest, identifyShopper } from '../lib/whisperr-identity';
import { WelcomeOfferService } from '../services/welcome-offer-service';
import { isGeorgiaCountry, resolveShippingRate } from '../lib/shipping';

type CheckoutStep = 'shipping' | 'payment';

/** Temporary. Set true to collect order requests without Flitt. */
const CARD_PAYMENTS_HELD = false;

/** Preset destinations; anything else is typed under Other. */
const CHECKOUT_COUNTRY_CODES = [
  'GE', 'AM', 'AZ', 'TR', 'RU', 'UA', 'DE', 'FR', 'GB', 'US', 'OTHER',
] as const;

export const CheckoutPage = () => {
  const fmt = useFormatPrice();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { items, getSubtotal, refreshPrices, startCheckout } = useCartStore();
  const { user, isAuthenticated } = useAuthStore();
  const settings = useSettingsStore(s => s.settings);
  const whisperr = useWhisperr();
  const [step, setStep] = useState<CheckoutStep>('shipping');
  const [isLoading, setIsLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(
    () => sessionStorage.getItem(PaymentService.PENDING_ORDER_KEY),
  );
  const [heldOrderNumber, setHeldOrderNumber] = useState<string | null>(null);
  const [holdAttempt, setHoldAttempt] = useState(0);
  const [chargedTotal, setChargedTotal] = useState<number | null>(null);
  const [serverPricing, setServerPricing] = useState<{
    subtotal: number;
    discountAmount: number;
    shipping: number;
    tax: number;
    total: number;
  } | null>(null);
  const [welcomeEligible, setWelcomeEligible] = useState(false);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('new');
  const [saveAddress, setSaveAddress] = useState(false);
  const [recallConsent, setRecallConsent] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [countryOther, setCountryOther] = useState('');
  const flittRootRef = useRef<HTMLDivElement>(null);
  const mountedTokenRef = useRef<string | null>(null);
  const prefilledRef = useRef(false);
  useEffect(() => {
    if (step !== 'payment') return;
    track('begin_checkout', {
      currency: settings.currency || 'GEL',
      value: getSubtotal(),
      items: itemsOfCart(items),
    });
    WhisperrEvents.beginCheckout({
      items: JSON.stringify(items.map(line => ({
        product_id: line.product?.id ?? null,
        variant_id: line.selectedVariant?.id ?? null,
        quantity: line.quantity,
      }))),
      value: getSubtotal(),
      currency: settings.currency || 'GEL',
    });
    // Reported once per arrival at the payment step, not on every re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const [address, setAddress] = useState<Address>({
    email: '', firstName: '', lastName: '', phone: '', address1: '', address2: '', city: '', state: '', zip: '', country: 'GE'
  });

  const subtotal = getSubtotal();
  const baseTotals = calculateTotals(subtotal, settings, address.country);
  const flatShippingRate = resolveShippingRate(settings, address.country);
  const previewDiscount = welcomeEligible ? Math.round(subtotal * 10) / 100 : 0;
  const previewTax = Math.round((subtotal - previewDiscount) * settings.taxRate * 100) / 100;
  const previewTotal = Math.round(
    (subtotal - previewDiscount + baseTotals.shipping + previewTax) * 100,
  ) / 100;
  const displaySubtotal = serverPricing?.subtotal ?? subtotal;
  const displayDiscount = serverPricing?.discountAmount ?? previewDiscount;
  const shipping = serverPricing?.shipping ?? baseTotals.shipping;
  const tax = serverPricing?.tax ?? previewTax;
  const total = serverPricing?.total ?? previewTotal;
  const displayTotal = chargedTotal ?? total;
  const countrySelectValue = (() => {
    const code = String(address.country || 'GE').trim().toUpperCase();
    if ((CHECKOUT_COUNTRY_CODES as readonly string[]).includes(code) && code !== 'OTHER') {
      return code;
    }
    if (!code || code === 'OTHER') return 'OTHER';
    return 'OTHER';
  })();
  const [wmBefore, wmAccent] = splitWordmark(settings.storeName || 'LesiKo');

  // Refresh sale/catalogue prices as soon as checkout opens.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setRefreshing(true);
      try {
        await refreshPrices();
      } finally {
        if (!cancelled) setRefreshing(false);
      }
    })();
    return () => { cancelled = true; };
  }, [refreshPrices]);

  // Prefill from signed-in profile + address book.
  useEffect(() => {
    if (!isAuthenticated || !user || prefilledRef.current) return;
    prefilledRef.current = true;
    setAddress((prev) => ({
      ...prev,
      email: user.email,
      firstName: prev.firstName || user.firstName,
      lastName: prev.lastName || user.lastName,
    }));
    AddressService.getAddresses(user.id).then((list) => {
      setSavedAddresses(list);
      const def = list.find((a) => a.isDefault) || list[0];
      if (def) {
        setSelectedAddressId(def.id);
        setAddress({
          email: user.email,
          firstName: def.firstName,
          lastName: def.lastName,
          phone: def.phone || '',
          address1: def.address1,
          address2: def.address2 || '',
          city: def.city,
          state: def.state,
          zip: def.zip,
          country: def.country || 'GE',
        });
      }
    });
  }, [isAuthenticated, user]);

  useEffect(() => {
    let active = true;
    if (!isAuthenticated) {
      setWelcomeEligible(false);
      return;
    }
    WelcomeOfferService.getStatus().then(status => {
      if (active) setWelcomeEligible(status.eligible);
    });
    return () => { active = false; };
  }, [isAuthenticated]);

  useEffect(() => {
    if (!refreshing && items.length === 0 && step === 'shipping') {
      navigate('/cart');
    }
  }, [items, navigate, step, refreshing]);

  // A ticked call box and a callable phone reach Recall before the shopper
  // finishes delivery, so leaving the page is still an abandoned checkout.
  useEffect(() => {
    if (step !== 'shipping') return;
    RecallCheckout.scheduleForm(address, recallConsent, items);
  }, [step, address, recallConsent, items]);

  const applySavedAddress = (id: string) => {
    setSelectedAddressId(id);
    if (id === 'new') {
      setCountryOther('');
      setAddress((prev) => ({
        ...prev,
        email: user?.email || prev.email,
        firstName: user?.firstName || '',
        lastName: user?.lastName || '',
        phone: '',
        address1: '',
        address2: '',
        city: '',
        state: '',
        zip: '',
        country: 'GE',
      }));
      return;
    }
    const def = savedAddresses.find((a) => a.id === id);
    if (!def) return;
    const country = def.country || 'GE';
    const code = country.trim().toUpperCase();
    if ((CHECKOUT_COUNTRY_CODES as readonly string[]).includes(code) && code !== 'OTHER') {
      setCountryOther('');
    } else {
      setCountryOther(country);
    }
    setAddress({
      email: user?.email || def.email,
      firstName: def.firstName,
      lastName: def.lastName,
      phone: def.phone || '',
      address1: def.address1,
      address2: def.address2 || '',
      city: def.city,
      state: def.state,
      zip: def.zip,
      country,
    });
  };

  const setCountryFromSelect = (value: string) => {
    if (value === 'OTHER') {
      const next = countryOther.trim() || 'OTHER';
      setAddress(prev => ({ ...prev, country: next }));
      return;
    }
    setCountryOther('');
    setAddress(prev => ({ ...prev, country: value }));
  };

  const handleShippingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const country = address.country.trim();
    if (!country || country.toUpperCase() === 'OTHER') {
      setError(t('checkout.countryRequired'));
      return;
    }
    setError(null);
    if (isAuthenticated && user && saveAddress && selectedAddressId === 'new') {
      try {
        await AddressService.addAddress(user.id, { ...address, email: user.email }, savedAddresses.length === 0);
      } catch {
        // Non-blocking — still continue to payment.
      }
    }
    RecallCheckout.saveForm(address, recallConsent, items);
    mountedTokenRef.current = null;
    if (isAuthenticated && user) {
      if (user.role !== 'admin') {
        // Prefer the account email; fall back to the checkout field so Whisperr
        // always gets an address at this step (Email permission: Yes).
        identifyShopper(whisperr, user.id, {
          firstName: address.firstName,
          lastName: address.lastName,
          email: user.email || address.email,
          emailOptedIn: marketingOptIn,
        });
        if (marketingOptIn) void AuthService.recordMarketingOptIn();
      }
    } else {
      void identifyGuest(whisperr, {
        firstName: address.firstName,
        lastName: address.lastName,
        email: address.email,
        emailOptedIn: marketingOptIn,
      });
    }
    setStep('payment');
    window.scrollTo(0, 0);
  };

  const makeOrder = (): Order => {
    const orderNumber = `LK${Date.now().toString().slice(-8)}`;
    return {
      id: crypto.randomUUID(),
      orderNumber,
      customerName: `${address.firstName} ${address.lastName}`.trim(),
      shippingAddress: address,
      items,
      paymentStatus: 'pending',
      status: 'Processing',
      subtotal,
      discountCode: welcomeEligible ? 'WELCOME10' : undefined,
      discountAmount: previewDiscount,
      shipping,
      tax,
      total,
      createdAt: new Date().toISOString().split('T')[0],
      flittOrderId: orderNumber,
      shippingQuote: DeliveryService.fallbackSnapshot(flatShippingRate),
    };
  };

  useEffect(() => {
    if (!CARD_PAYMENTS_HELD) return;
    if (step !== 'payment' || items.length === 0 || refreshing) return;

    let cancelled = false;
    const fingerprint = cartCheckoutFingerprint(
      items,
      address,
      `flat:${String(address.country || 'GE').toUpperCase()}`,
    );

    const boot = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const reuseOrderId = PaymentService.getReusablePendingOrderId(fingerprint);
        const saved = await PaymentService.saveHeldOrder(makeOrder(), {
          reuseOrderId,
          bootKey: fingerprint,
        });
        if (cancelled) return;

        setPendingOrderId(saved.orderId);
        setHeldOrderNumber(saved.orderNumber);
        setServerPricing({
          subtotal: saved.subtotal,
          discountAmount: saved.discountAmount,
          shipping: saved.shipping,
          tax: saved.tax,
          total: saved.total,
        });
        RecallCheckout.linkOrder(saved.orderId, saved.publicToken);
        if (saved.created) {
          WhisperrEvents.checkoutContactSubmitted({
            checkoutId: startCheckout(),
            orderId: saved.orderId,
            isSignedIn: isAuthenticated,
            cartLineCount: items.length,
          });
        }
        await PaymentService.notifyCheckoutHeld(saved.orderId, saved.publicToken);
      } catch (err: any) {
        if (!cancelled) setError(err?.message || t('checkout.requestFailed'));
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    boot();
    return () => { cancelled = true; };
    // The hold runs once per arrival at payment, and again only when Retry is pressed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, refreshing, holdAttempt]);

  useEffect(() => {
    if (CARD_PAYMENTS_HELD) return;
    if (step !== 'payment' || items.length === 0 || refreshing) return;
    if (mountedTokenRef.current) return;

    let cancelled = false;
    const fingerprint = cartCheckoutFingerprint(
      items,
      address,
      `flat:${String(address.country || 'GE').toUpperCase()}`,
    );

    const boot = async () => {
      setIsLoading(true);
      setError(null);
      let failureCategory = 'payment_assets_load_failed';
      try {
        const reuseOrderId = PaymentService.getReusablePendingOrderId(fingerprint);
        const newOrder = makeOrder();

        await PaymentService.loadFlittAssets();
        failureCategory = 'order_creation_failed';
        const tokenResult = await PaymentService.startCheckout(newOrder, i18n.language, {
          reuseOrderId,
          bootKey: fingerprint,
        });
        if (cancelled) return;

        setPendingOrderId(tokenResult.orderId);
        if (typeof tokenResult.total === 'number') {
          setChargedTotal(tokenResult.total);
          setServerPricing({
            subtotal: Number(tokenResult.subtotal ?? subtotal),
            discountAmount: Number(tokenResult.discountAmount || 0),
            shipping: Number(tokenResult.shipping ?? shipping),
            tax: Number(tokenResult.tax ?? tax),
            total: tokenResult.total,
          });
        }
        failureCategory = 'payment_token_failed';
        if (!tokenResult.publicToken) throw new Error('Missing order access token');
        PaymentService.rememberPendingCheckout(tokenResult.orderId, fingerprint, tokenResult.publicToken);
        RecallCheckout.linkOrder(tokenResult.orderId, tokenResult.publicToken);
        if (tokenResult.orderId !== reuseOrderId) {
          WhisperrEvents.checkoutContactSubmitted({
            checkoutId: startCheckout(),
            orderId: tokenResult.orderId,
            isSignedIn: isAuthenticated,
            cartLineCount: items.length,
          });
        }

        failureCategory = 'payment_widget_mount_failed';
        await new Promise((r) => requestAnimationFrame(() => r(null)));
        if (!flittRootRef.current || cancelled) return;

        flittRootRef.current.innerHTML = '';
        const confirmationPath = `/order-confirmation?order=${encodeURIComponent(tokenResult.orderId)}&token=${encodeURIComponent(tokenResult.publicToken)}`;
        PaymentService.mountCheckout(
          '#flitt-checkout',
          tokenResult.token,
          { storeName: settings.storeName, siteUrl: settings.siteUrl },
          {
            // Both paths land on confirmation and poll — Flitt sometimes fires
            // "error" even when the server callback later marks the order paid.
            onSuccess: () => navigate(confirmationPath),
            onError: () => navigate(confirmationPath),
          },
        );
        mountedTokenRef.current = tokenResult.token;
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || 'Could not start payment');
          WhisperrEvents.paymentFormStartFailed({
            failureCategory,
            cartTotal: total,
            currency: settings.currency || 'GEL',
            courierProviderId: null,
          });
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    boot();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, refreshing]);

  // Wallet sheets (Apple Pay) sometimes finish without Flitt's in-page success
  // event or response_url redirect. Poll the pending order and leave checkout
  // once the server callback marks it paid.
  useEffect(() => {
    if (CARD_PAYMENTS_HELD) return;
    if (step !== 'payment' || !pendingOrderId) return;
    const publicToken = sessionStorage.getItem(PaymentService.PENDING_TOKEN_KEY);
    if (!publicToken) return;

    let cancelled = false;
    let ticks = 0;
    const confirmationPath = `/order-confirmation?order=${encodeURIComponent(pendingOrderId)}&token=${encodeURIComponent(publicToken)}`;

    const tick = async () => {
      ticks += 1;
      if (ticks > 90 || cancelled) return;
      try {
        const order = await PaymentService.getOrderStatus(pendingOrderId, publicToken);
        if (cancelled) return;
        if (order?.paymentStatus === 'paid' || order?.paymentStatus === 'failed') {
          navigate(confirmationPath);
        }
      } catch {
        // Keep polling; transient network errors are fine.
      }
    };

    const id = window.setInterval(tick, 2000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [step, pendingOrderId, navigate]);

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      <SEO title={t('common.checkout')} noindex />

      <div className="bg-white border-b border-gray-200 py-4">
        <div className="container mx-auto px-4 flex justify-between items-center">
          <div className="font-heading font-bold text-2xl tracking-tight text-brand-dark">
            {wmBefore}<span className="text-brand-green">{wmAccent}</span>{' '}
            <span className="text-gray-400 text-lg font-sans font-normal ml-2">{t('common.checkout')}</span>
          </div>
          <div className="flex items-center text-sm font-medium text-gray-500">
            {t('checkout.payment')}
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8">
        <div className="flex flex-col lg:flex-row gap-8">
          <div className="lg:w-2/3">
            <div className="flex items-center mb-8">
              <div className={`flex items-center ${step === 'shipping' ? 'text-brand-green' : 'text-gray-400'}`}>
                <div className={`w-8 h-8 rounded-full flex items-center justify-center border-2 ${step === 'shipping' ? 'border-brand-green font-bold' : 'border-gray-300'}`}>1</div>
                <span className="ml-2 font-medium">{t('checkout.details')}</span>
              </div>
              <div className="w-12 h-px bg-gray-300 mx-4"></div>
              <div className={`flex items-center ${step !== 'shipping' ? 'text-brand-green' : 'text-gray-400'}`}>
                <div className={`w-8 h-8 rounded-full flex items-center justify-center border-2 ${step !== 'shipping' ? 'border-brand-green font-bold' : 'border-gray-300'}`}>2</div>
                <span className="ml-2 font-medium">{t('checkout.payment')}</span>
              </div>
            </div>

            {step === 'shipping' && (
              <form onSubmit={handleShippingSubmit} className="bg-white rounded-lg shadow-sm p-6 animate-fade-in">
                <h2 className="text-xl font-heading font-bold mb-6">{t('checkout.contact')}</h2>

                {refreshing && (
                  <p className="text-sm text-gray-400 mb-4 flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" /> {t('checkout.updatingPrices')}
                  </p>
                )}

                <div className="space-y-4">
                  {isAuthenticated && savedAddresses.length > 0 && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">{t('checkout.selectSavedAddress')}</label>
                      <select
                        className="w-full p-2 border border-gray-300 rounded focus:ring-2 focus:ring-brand-green outline-none"
                        value={selectedAddressId}
                        onChange={(e) => applySavedAddress(e.target.value)}
                      >
                        {savedAddresses.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.firstName} {a.lastName} — {a.address1}{a.isDefault ? ` (${t('account.default')})` : ''}
                          </option>
                        ))}
                        <option value="new">{t('checkout.useNewAddress')}</option>
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">{t('checkout.email')}</label>
                    <input
                      type="email" required
                      readOnly={isAuthenticated}
                      className={`w-full p-2 border border-gray-300 rounded focus:ring-2 focus:ring-brand-green outline-none ${isAuthenticated ? 'bg-gray-50 text-gray-600' : ''}`}
                      value={address.email}
                      onChange={(e) => setAddress({ ...address, email: e.target.value })}
                    />
                    <label className="mt-2 flex items-start gap-2 text-xs leading-snug text-gray-600 cursor-pointer">
                      <input
                        type="checkbox"
                        name="marketingEmailOptIn"
                        className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-brand-green focus:ring-brand-green"
                        checked={marketingOptIn}
                        onChange={(e) => setMarketingOptIn(e.target.checked)}
                      />
                      <span>{t('auth.marketingEmailOptIn')}</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">{t('checkout.firstName')}</label>
                      <input
                        type="text" required
                        className="w-full p-2 border border-gray-300 rounded focus:ring-2 focus:ring-brand-green outline-none"
                        value={address.firstName}
                        onChange={(e) => setAddress({ ...address, firstName: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">{t('checkout.lastName')}</label>
                      <input
                        type="text" required
                        className="w-full p-2 border border-gray-300 rounded focus:ring-2 focus:ring-brand-green outline-none"
                        value={address.lastName}
                        onChange={(e) => setAddress({ ...address, lastName: e.target.value })}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">{t('checkout.phone')}</label>
                    <input
                      type="tel" required
                      className="w-full p-2 border border-gray-300 rounded focus:ring-2 focus:ring-brand-green outline-none"
                      value={address.phone}
                      onChange={(e) => setAddress({ ...address, phone: e.target.value })}
                    />
                    <label className="mt-2 flex items-start gap-2 text-xs leading-snug text-gray-600 cursor-pointer">
                      <input
                        type="checkbox"
                        name="recallConsent"
                        className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-brand-green focus:ring-brand-green"
                        checked={recallConsent}
                        onChange={(e) => setRecallConsent(e.target.checked)}
                      />
                      <span>{t('checkout.recallConsent')}</span>
                    </label>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">{t('checkout.address')}</label>
                    <input
                      type="text" required
                      className="w-full p-2 border border-gray-300 rounded focus:ring-2 focus:ring-brand-green outline-none"
                      value={address.address1}
                      onChange={(e) => setAddress({ ...address, address1: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">{t('checkout.apt')}</label>
                    <input
                      type="text"
                      className="w-full p-2 border border-gray-300 rounded focus:ring-2 focus:ring-brand-green outline-none"
                      value={address.address2}
                      onChange={(e) => setAddress({ ...address, address2: e.target.value })}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">{t('checkout.city')}</label>
                      <input
                        type="text" required
                        className="w-full p-2 border border-gray-300 rounded focus:ring-2 focus:ring-brand-green outline-none"
                        value={address.city}
                        onChange={(e) => setAddress({ ...address, city: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">{t('checkout.stateOptional')}</label>
                      <input
                        type="text"
                        className="w-full p-2 border border-gray-300 rounded focus:ring-2 focus:ring-brand-green outline-none"
                        value={address.state}
                        onChange={(e) => setAddress({ ...address, state: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">{t('checkout.zipOptional')}</label>
                      <input
                        type="text"
                        className="w-full p-2 border border-gray-300 rounded focus:ring-2 focus:ring-brand-green outline-none"
                        value={address.zip}
                        onChange={(e) => setAddress({ ...address, zip: e.target.value })}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">{t('checkout.country')}</label>
                    <select
                      required
                      className="w-full p-2 border border-gray-300 rounded focus:ring-2 focus:ring-brand-green outline-none"
                      value={countrySelectValue}
                      onChange={(e) => setCountryFromSelect(e.target.value)}
                    >
                      {CHECKOUT_COUNTRY_CODES.map((code) => (
                        <option key={code} value={code}>
                          {t(`checkout.countries.${code}`)}
                        </option>
                      ))}
                    </select>
                    {countrySelectValue === 'OTHER' && (
                      <input
                        type="text"
                        required
                        className="mt-2 w-full p-2 border border-gray-300 rounded focus:ring-2 focus:ring-brand-green outline-none"
                        placeholder={t('checkout.countryOtherPlaceholder')}
                        value={countryOther}
                        onChange={(e) => {
                          const value = e.target.value;
                          setCountryOther(value);
                          setAddress(prev => ({ ...prev, country: value.trim() || 'OTHER' }));
                        }}
                      />
                    )}
                    <p className="mt-2 text-xs text-gray-500">
                      {isGeorgiaCountry(address.country)
                        ? t('checkout.flatShippingGeorgia', { amount: fmt(flatShippingRate) })
                        : t('checkout.flatShippingAbroad', { amount: fmt(flatShippingRate) })}
                      {settings.freeShippingThreshold > 0 && (
                        <>{' '}{t('checkout.flatShippingFreeOver', { amount: fmt(settings.freeShippingThreshold) })}</>
                      )}
                    </p>
                  </div>
                </div>

                {isAuthenticated && selectedAddressId === 'new' && (
                  <label className="mt-4 flex items-center gap-2 text-sm text-gray-600">
                    <input
                      type="checkbox"
                      checked={saveAddress}
                      onChange={(e) => setSaveAddress(e.target.checked)}
                    />
                    {t('checkout.saveAddress')}
                  </label>
                )}

                {error && step === 'shipping' && (
                  <div className="mt-4 bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded text-sm">{error}</div>
                )}

                <div className="mt-8 flex justify-end">
                  <Button
                    type="submit"
                    size="lg"
                    disabled={refreshing || items.length === 0}
                  >
                    {t('checkout.continueToPayment')}
                  </Button>
                </div>
              </form>
            )}

            {step === 'payment' && CARD_PAYMENTS_HELD && (
              <div className="bg-white rounded-lg shadow-sm p-6 animate-fade-in">
                {isLoading && (
                  <div className="flex flex-col items-center justify-center py-16 text-gray-500 gap-3">
                    <Loader2 className="w-8 h-8 animate-spin text-brand-green" />
                    <p className="text-sm">{t('checkout.holdSending')}</p>
                  </div>
                )}
                {!isLoading && !error && heldOrderNumber && (
                  <>
                    <p className="text-xs font-bold uppercase tracking-wider text-brand-green mb-3">
                      {t('checkout.holdLabel')}
                    </p>
                    <h2 className="text-xl font-heading font-bold text-gray-900 mb-3">
                      {t('checkout.holdTitle')}
                    </h2>
                    <p className="text-sm text-gray-600 leading-relaxed">{t('checkout.holdNotCharged')}</p>
                    <p className="text-sm text-gray-600 leading-relaxed mt-2">
                      {t('checkout.holdReachOut', { email: address.email })}
                    </p>
                    <p className="mt-6 text-sm text-gray-500">
                      {t('checkout.order')}{' '}
                      <span className="font-heading font-bold text-gray-900">{heldOrderNumber}</span>
                    </p>
                  </>
                )}
                {!isLoading && error && (
                  <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded mb-6">
                    <p>{error}</p>
                    <button
                      type="button"
                      className="mt-3 text-sm font-medium text-gray-900 underline"
                      onClick={() => setHoldAttempt((n) => n + 1)}
                    >
                      {t('checkout.retry')}
                    </button>
                  </div>
                )}
                <div className="mt-8 flex justify-between items-center gap-4">
                  <button
                    type="button"
                    onClick={() => setStep('shipping')}
                    className="text-gray-500 hover:text-gray-900 font-medium"
                  >
                    {t('checkout.backToShipping')}
                  </button>
                  {!isLoading && !error && heldOrderNumber && (
                    <Button type="button" size="lg" onClick={() => navigate('/')}>
                      {t('checkout.holdBackToShop')}
                    </Button>
                  )}
                </div>
              </div>
            )}

            {step === 'payment' && !CARD_PAYMENTS_HELD && (
              <div className="bg-white rounded-lg shadow-sm p-6 animate-fade-in">
                <h2 className="text-xl font-heading font-bold mb-2 flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-brand-green" />
                  {t('checkout.paymentMethod')}
                </h2>
                <p className="text-sm text-gray-500 mb-4">
                  {t('checkout.pay')} {fmt(displayTotal)} · {settings.currency || 'GEL'}
                </p>
                <p className="text-sm text-gray-600 leading-relaxed mb-6">
                  {t('checkout.courierAfterPayment')}
                </p>
                <p className="text-xs text-gray-400 mb-6">
                  <Trans
                    i18nKey="checkout.agreeTerms"
                    components={{
                      terms: <Link to="/terms" className="underline hover:text-gray-700" />,
                      privacy: <Link to="/privacy" className="underline hover:text-gray-700" />
                    }}
                  />
                </p>
                {error && <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded mb-6">{error}</div>}
                {isLoading && (
                  <div className="flex flex-col items-center justify-center py-16 text-gray-500 gap-3">
                    <Loader2 className="w-8 h-8 animate-spin text-brand-green" />
                    <p className="text-sm">{t('checkout.preparing')}</p>
                  </div>
                )}
                <div id="flitt-checkout" ref={flittRootRef} className={isLoading ? 'hidden' : 'min-h-[320px]'} />
                <div className="mt-6 flex justify-between items-center">
                  <button
                    type="button"
                    onClick={() => {
                      mountedTokenRef.current = null;
                      setChargedTotal(null);
                      setStep('shipping');
                    }}
                    className="text-gray-500 hover:text-gray-900 font-medium"
                  >
                    {t('checkout.backToShipping')}
                  </button>
                  {pendingOrderId && (
                    <button
                      type="button"
                      className="text-sm text-gray-400 hover:text-brand-dark"
                      onClick={() => navigate(`/order-confirmation?order=${pendingOrderId}`)}
                    >
                      {t('checkout.alreadyPaid')}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="lg:w-1/3">
            <OrderSummary
              items={items}
              subtotal={displaySubtotal}
              discountAmount={displayDiscount}
              shipping={shipping}
              tax={tax}
              total={displayTotal}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
