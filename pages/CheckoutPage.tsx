
import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CreditCard, Loader2, MessageCircle } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';
import { useCartStore } from '../store/cart-store';
import { useAuthStore } from '../store/auth-store';
import { useSettingsStore, calculateTotals } from '../store/settings-store';
import { Button } from '../components/ui/Button';
import { OrderSummary } from '../components/checkout/OrderSummary';
import { cartCheckoutFingerprint, PaymentService } from '../services/payment-service';
import { AddressService } from '../services/address-service';
import { AuthService } from '../services/auth-service';
import { CourierQuoteOption, DeliveryService, QuoteResponse } from '../services/delivery-service';
import { Address, Order, SavedAddress, ShippingQuote } from '../types';
import { SEO } from '../components/seo/SEO';
import { useFormatPrice } from '../lib/format';
import { splitWordmark } from '../lib/wordmark';
import { itemsOfCart, track } from '../lib/analytics';
import { WhisperrEvents } from '../whisperr-events';
import { openRecall } from '../lib/recall';
import { RecallCheckout } from '../lib/recall-checkout';
import { useWhisperr } from '@whisperr/react';
import { identifyGuest, identifyShopper } from '../lib/whisperr-identity';
import { resolvePrice } from '../lib/pricing';
import { WelcomeOfferService } from '../services/welcome-offer-service';

type CheckoutStep = 'shipping' | 'request' | 'payment';

const sandboxHost = () =>
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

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
  const [chargedTotal, setChargedTotal] = useState<number | null>(null);
  const [serverPricing, setServerPricing] = useState<{
    subtotal: number;
    discountAmount: number;
    shipping: number;
    tax: number;
    total: number;
  } | null>(null);
  const [welcomeEligible, setWelcomeEligible] = useState(false);
  const [createdRequest, setCreatedRequest] = useState<
    Awaited<ReturnType<typeof PaymentService.createPendingOrder>> | null
  >(null);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('new');
  const [saveAddress, setSaveAddress] = useState(false);
  const [recallConsent, setRecallConsent] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [quoting, setQuoting] = useState(false);
  const [quoteResult, setQuoteResult] = useState<QuoteResponse | null>(null);
  const [selectedCourier, setSelectedCourier] = useState<CourierQuoteOption | null>(null);
  const [quoteNotice, setQuoteNotice] = useState<string | null>(null);
  const flittRootRef = useRef<HTMLDivElement>(null);
  const mountedTokenRef = useRef<string | null>(null);
  const prefilledRef = useRef(false);
  const [sandboxAvailable, setSandboxAvailable] = useState(false);

  useEffect(() => {
    setSandboxAvailable(sandboxHost());
  }, []);

  useEffect(() => {
    if (step !== 'request' && step !== 'payment') return;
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
  const quotedFee = selectedCourier?.fee
    ?? (quoteResult && !quoteResult.configured ? quoteResult.fallbackFee : undefined)
    ?? (quoteResult && quoteResult.quotes.length === 0 ? quoteResult.fallbackFee : undefined);
  const baseTotals = calculateTotals(subtotal, settings, quotedFee ?? null);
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
  const needsCourierPick = !!quoteResult?.configured && quoteResult.quotes.length > 0 && !selectedCourier;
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

  const clearQuotes = () => {
    setQuoteResult(null);
    setSelectedCourier(null);
    setQuoteNotice(null);
    setAddress(prev => {
      const next = { ...prev };
      delete next.lat;
      delete next.lng;
      return next;
    });
  };

  const applySavedAddress = (id: string) => {
    setSelectedAddressId(id);
    clearQuotes();
    if (id === 'new') {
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
      country: def.country || 'GE',
    });
  };

  const lookupCouriers = async (): Promise<QuoteResponse | null> => {
    setQuoting(true);
    setQuoteNotice(null);
    setSelectedCourier(null);
    try {
      const result = await DeliveryService.quote({
        address1: address.address1,
        address2: address.address2,
        city: address.city,
        lat: address.lat,
        lng: address.lng,
      });
      setQuoteResult(result);
      if (result.lat != null && result.lng != null) {
        setAddress(prev => ({ ...prev, lat: result.lat, lng: result.lng }));
      }
      if (result.error) {
        setQuoteNotice(
          result.errorCode === 'address_not_found' ? t('checkout.addressNotFound') : result.error,
        );
      }
      if (result.configured && result.quotes.length === 0 && !result.error) {
        setQuoteNotice(t('checkout.deliveryFallback', { amount: fmt(result.fallbackFee ?? settings.shippingRate) }));
      }
      if (!result.configured) {
        setQuoteNotice(t('checkout.deliveryFallback', { amount: fmt(result.fallbackFee ?? settings.shippingRate) }));
      }
      if (!result.error) {
        // Delivery was quotable: either real courier options came back, or the
        // configured flat fallback fee applies.
        WhisperrEvents.deliveryOptionsReturned({
          courierProviderIds: result.quotes.map(option => option.providerId).join(','),
          courierNames: result.quotes.map(option => option.providerName).join(','),
          fees: result.quotes.map(option => option.fee).join(','),
          etaMinutes: result.quotes.map(option => option.etaMinutes ?? '').join(','),
          usedFallbackFee: !result.configured || result.quotes.length === 0,
        });
      }
      return result;
    } catch (err: any) {
      const fallback: QuoteResponse = { configured: false, quotes: [], fallbackFee: settings.shippingRate };
      setQuoteResult(fallback);
      setQuoteNotice(err?.message || t('checkout.deliveryFallback', { amount: fmt(settings.shippingRate) }));
      return fallback;
    } finally {
      setQuoting(false);
    }
  };

  const handleShippingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    let result = quoteResult;
    if (!result) {
      result = await lookupCouriers();
      if (!result) return;
    }
    if (result.errorCode === 'address_not_found' || (result.error && result.configured && !(result.quotes && result.quotes.length))) {
      setQuoteNotice(
        result.errorCode === 'address_not_found' ? t('checkout.addressNotFound') : result.error,
      );
      WhisperrEvents.deliveryAddressNotServiceable({
        deliveryErrorCategory: result.errorCode || 'no_courier_available',
        courierServiceConfigured: !!result.configured,
        quoteCount: result.quotes?.length ?? 0,
        fallbackFeeAvailable: result.fallbackFee != null,
      });
      return;
    }
    if (result.configured && result.quotes.length > 0 && !selectedCourier) {
      setQuoteNotice(t('checkout.pickCourierHint'));
      return;
    }
    if (isAuthenticated && user && saveAddress && selectedAddressId === 'new') {
      try {
        await AddressService.addAddress(user.id, { ...address, email: user.email }, savedAddresses.length === 0);
      } catch {
        // Non-blocking — still continue to payment.
      }
    }
    RecallCheckout.saveForm(address, recallConsent, items);
    if (isAuthenticated && user) {
      if (user.role !== 'admin') {
        identifyShopper(whisperr, user.id, { ...address, email: user.email, emailOptedIn: marketingOptIn });
        if (marketingOptIn) void AuthService.recordMarketingOptIn();
      }
    } else {
      void identifyGuest(whisperr, { ...address, emailOptedIn: marketingOptIn });
    }
    setStep('request');
    window.scrollTo(0, 0);
  };

  const makeOrder = (): Order => {
    const orderNumber = `LK${Date.now().toString().slice(-8)}`;
    const coordsReady = quoteResult?.lat != null && quoteResult?.lng != null
      && quoteResult.fromLat != null && quoteResult.fromLng != null;
    const shippingQuote: ShippingQuote = selectedCourier && coordsReady
      ? DeliveryService.toSnapshot(selectedCourier, {
          lat: quoteResult.lat!,
          lng: quoteResult.lng!,
          fromLat: quoteResult.fromLat!,
          fromLng: quoteResult.fromLng!,
        })
      : DeliveryService.fallbackSnapshot(quotedFee ?? settings.shippingRate);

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
      shippingQuote,
    };
  };

  const sendRequest = async () => {
    if (isLoading) return;
    setIsLoading(true);
    setError(null);
    let created = createdRequest;
    try {
      if (!created) {
        created = await PaymentService.createPendingOrder(makeOrder());
        const fingerprint = cartCheckoutFingerprint(
          items,
          address,
          selectedCourier ? String(selectedCourier.providerId) : 'fallback',
        );
        PaymentService.rememberPendingCheckout(created.orderId, fingerprint, created.publicToken);
        RecallCheckout.orderRequested(created.orderId, created.publicToken);
        WhisperrEvents.checkoutContactSubmitted({
          checkoutId: startCheckout(),
          orderId: created.orderId,
          isSignedIn: isAuthenticated,
          cartLineCount: items.length,
        });
        setCreatedRequest(created);
        setPendingOrderId(created.orderId);
        setChargedTotal(created.total);
        setServerPricing({
          subtotal: created.subtotal,
          discountAmount: created.discountAmount,
          shipping: created.shipping,
          tax: created.tax,
          total: created.total,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('checkout.requestFailed'));
      setIsLoading(false);
      return;
    }

    const currency = settings.currency || 'GEL';
    openRecall(i18n.language, {
      orderId: created.orderId,
      orderNumber: created.orderNumber,
      name: `${address.firstName} ${address.lastName}`.trim(),
      phone: address.phone,
      email: address.email,
      address: [address.address1, address.address2, address.city, address.state, address.zip, address.country].filter(Boolean).join(', '),
      currency,
      total: created.total,
      discountAmount: created.discountAmount,
      items: items.map(line => ({
        name: line.selectedVariant ? `${line.product.name} (${line.selectedVariant.name})` : line.product.name,
        quantity: line.quantity,
        price: resolvePrice(line.product, line.selectedVariant).price,
      })),
    });
    setIsLoading(false);
  };

  // Localhost only. The live site never mounts Flitt; this is how the sandbox
  // card form can still be tried from the dev server.
  useEffect(() => {
    if (step !== 'payment' || !sandboxAvailable || items.length === 0 || refreshing) return;
    if (mountedTokenRef.current) return;

    let cancelled = false;
    const fingerprint = cartCheckoutFingerprint(
      items,
      address,
      selectedCourier ? String(selectedCourier.providerId) : 'fallback',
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
        PaymentService.mountCheckout(
          '#flitt-checkout',
          tokenResult.token,
          { storeName: settings.storeName, siteUrl: settings.siteUrl },
          {
            onSuccess: () => navigate(`/order-confirmation?order=${tokenResult.orderId}`),
            onError: () => navigate(`/order-confirmation?order=${tokenResult.orderId}`),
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
            courierProviderId: selectedCourier?.providerId ?? null,
          });
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    boot();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, refreshing, sandboxAvailable]);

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
            {t('checkout.requestByChat')}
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
                <span className="ml-2 font-medium">{step === 'payment' ? t('checkout.payment') : t('checkout.request')}</span>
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
                      onChange={(e) => { clearQuotes(); setAddress({ ...address, address1: e.target.value }); }}
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">{t('checkout.apt')}</label>
                    <input
                      type="text"
                      className="w-full p-2 border border-gray-300 rounded focus:ring-2 focus:ring-brand-green outline-none"
                      value={address.address2}
                      onChange={(e) => { clearQuotes(); setAddress({ ...address, address2: e.target.value }); }}
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-4">
                    <div className="col-span-1">
                      <label className="block text-sm font-medium text-gray-700 mb-1">{t('checkout.zip')}</label>
                      <input
                        type="text" required
                        className="w-full p-2 border border-gray-300 rounded focus:ring-2 focus:ring-brand-green outline-none"
                        value={address.zip}
                        onChange={(e) => setAddress({ ...address, zip: e.target.value })}
                      />
                    </div>
                    <div className="col-span-1">
                      <label className="block text-sm font-medium text-gray-700 mb-1">{t('checkout.city')}</label>
                      <input
                        type="text" required
                        className="w-full p-2 border border-gray-300 rounded focus:ring-2 focus:ring-brand-green outline-none"
                        value={address.city}
                        onChange={(e) => { clearQuotes(); setAddress({ ...address, city: e.target.value }); }}
                      />
                    </div>
                    <div className="col-span-1">
                      <label className="block text-sm font-medium text-gray-700 mb-1">{t('checkout.state')}</label>
                      <input
                        type="text" required
                        className="w-full p-2 border border-gray-300 rounded focus:ring-2 focus:ring-brand-green outline-none"
                        value={address.state}
                        onChange={(e) => setAddress({ ...address, state: e.target.value })}
                      />
                    </div>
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

                <div className="mt-8 space-y-4">
                  <div>
                    <h3 className="text-sm font-bold uppercase tracking-wider text-gray-500 mb-3">{t('checkout.pickCourier')}</h3>
                    {quoteNotice && (
                      <p className="text-sm text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 mb-3">{quoteNotice}</p>
                    )}
                    {quoteResult?.quotes && quoteResult.quotes.length > 0 && (
                      <div className="space-y-2">
                        {quoteResult.quotes.map(option => {
                          const selected = selectedCourier?.providerId === option.providerId;
                          return (
                            <label
                              key={option.providerId}
                              className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer ${
                                selected ? 'border-brand-green bg-brand-green/5 ring-1 ring-brand-green' : 'border-gray-200 hover:border-gray-300'
                              }`}
                            >
                              <input
                                type="radio"
                                name="courier"
                                className="accent-brand-green"
                                checked={selected}
                                onChange={() => {
                                  setSelectedCourier(option);
                                  WhisperrEvents.courierSelected({
                                    courierProviderId: option.providerId,
                                    courierName: option.providerName,
                                    fee: option.fee,
                                    etaMinutes: option.etaMinutes ?? null,
                                  });
                                }}
                              />
                              {option.logoUrl ? (
                                <img src={option.logoUrl} alt="" className="w-8 h-8 object-contain" />
                              ) : (
                                <span className="w-8 h-8 rounded-full bg-gray-100" />
                              )}
                              <span className="flex-1 font-medium text-sm text-gray-900">
                                {option.providerName}
                                {option.etaMinutes ? (
                                  <span className="block text-xs text-gray-400 font-normal">{t('checkout.etaMinutes', { count: option.etaMinutes })}</span>
                                ) : null}
                              </span>
                              <span className="font-heading font-bold text-sm">{fmt(option.fee)}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      size="lg"
                      disabled={refreshing || items.length === 0 || quoting || needsCourierPick}
                    >
                      {quoting
                        ? t('checkout.checkingDelivery')
                        : !quoteResult
                          ? t('checkout.checkDelivery')
                          : t('checkout.continueToRequest')}
                    </Button>
                  </div>
                </div>
              </form>
            )}

            {step === 'request' && (
              <div className="bg-white rounded-lg shadow-sm p-6 animate-fade-in">
                <h2 className="text-xl font-heading font-bold mb-3 flex items-center gap-2">
                  <MessageCircle className="w-5 h-5 text-brand-green" />
                  {t('checkout.requestTitle')}
                </h2>
                <ul className="space-y-2 text-sm text-gray-600 mb-8">
                  <li>{t('checkout.requestPaymentSoon')}</li>
                  <li>{t('checkout.requestDeliverySoon')}</li>
                  <li>{t('checkout.requestConfirm')}</li>
                </ul>
                {error && (
                  <div role="alert" className="mb-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                    {error}
                  </div>
                )}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      setCreatedRequest(null);
                      setServerPricing(null);
                      setChargedTotal(null);
                      setStep('shipping');
                    }}
                    className="text-gray-500 hover:text-gray-900 font-medium text-left"
                  >
                    {t('checkout.backToShipping')}
                  </button>
                  <Button type="button" size="lg" onClick={sendRequest} isLoading={isLoading}>
                    {t('checkout.openChat')}
                  </Button>
                </div>
                {sandboxAvailable && (
                  <button
                    type="button"
                    className="mt-6 text-xs text-gray-400 hover:text-gray-700 underline"
                    onClick={() => {
                      mountedTokenRef.current = null;
                      setStep('payment');
                    }}
                  >
                    Test sandbox payment
                  </button>
                )}
              </div>
            )}

            {step === 'payment' && sandboxAvailable && (
              <div className="bg-white rounded-lg shadow-sm p-6 animate-fade-in">
                <h2 className="text-xl font-heading font-bold mb-2 flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-brand-green" />
                  {t('checkout.paymentMethod')}
                </h2>
                <p className="text-sm text-gray-500 mb-2">
                  {t('checkout.pay')} {fmt(displayTotal)} · {settings.currency || 'GEL'}
                </p>
                <p className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 mb-4">
                  Sandbox only. This card form is not shown on the live site.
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
                      setStep('request');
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
