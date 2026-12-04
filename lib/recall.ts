import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, supabase } from '../lib/supabase';

const WIDGET_SRC = 'https://whisperr-recall.vercel.app/widget.js';
const WIDGET_KEY = 'wk_live_jKiWmDLxo6hhqJYaqgSBP6lh';

export type RecallOrderContext = {
  orderId?: string;
  orderNumber?: string;
  name: string;
  phone?: string;
  email?: string;
  address: string;
  currency: string;
  total: number;
  discountAmount?: number;
  items: { name: string; quantity: number; price: number }[];
};

type RecallApi = {
  q?: unknown[][];
  open?: () => void;
  close?: () => void;
  setContext?: (context: RecallOrderContext) => void;
  identify?: (token: string) => void;
  purchase?: (order: { orderId: string; total: number; currency: string; items?: { productId: string; quantity: number; price: number }[] }) => void;
  on?: (event: string, fn: () => void) => void;
};

declare global {
  interface Window {
    Recall?: RecallApi;
    __recallWidgetLoaded?: boolean;
    __lesikoRecallEventsBound?: boolean;
    WhisperrSales?: {
      open?: () => void;
      close?: () => void;
      ready?: boolean;
    };
  }
}

const languageOf = (lng: string) => (lng || 'en').slice(0, 2);

export const ensureRecall = (language: string) => {
  if (typeof document === 'undefined') return;
  const lang = languageOf(language);
  let script = document.querySelector(`script[data-recall-widget="${WIDGET_KEY}"]`) as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.src = WIDGET_SRC;
    script.async = true;
    script.dataset.recallWidget = WIDGET_KEY;
    script.dataset.language = lang;
    document.body.appendChild(script);
    return;
  }
  if (!window.__recallWidgetLoaded) script.dataset.language = lang;
};

export const openRecall = (language: string, context: RecallOrderContext) => {
  ensureRecall(language);
  const send = () => {
    if (!window.Recall?.open) return false;
    window.Recall.setContext?.(context);
    window.Recall.open();
    return true;
  };
  if (send()) return;
  const timer = window.setInterval(() => {
    if (send()) window.clearInterval(timer);
  }, 200);
  window.setTimeout(() => window.clearInterval(timer), 8000);
};

export const identifyRecall = async () => {
  if (!supabase || !SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return;
  const { data } = await supabase.auth.getSession();
  const access = data.session?.access_token;
  if (!access) return;

  const res = await fetch(`${SUPABASE_URL}/functions/v1/recall`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${access}`,
    },
  });
  if (!res.ok) return;
  const body = await res.json().catch(() => ({}));
  if (typeof body.token === 'string') window.Recall?.identify?.(body.token);
};

const reported = new Set<string>();

export const recallPurchase = (order: {
  orderId: string;
  total: number;
  currency: string;
  items?: { productId: string; quantity: number; price: number }[];
}) => {
  if (!order.orderId || reported.has(order.orderId)) return;
  reported.add(order.orderId);
  const payload = {
    orderId: order.orderId,
    total: order.total,
    currency: order.currency || 'GEL',
    items: order.items ?? [],
  };
  const recall = (window.Recall = window.Recall || { q: [] });
  recall.q = recall.q || [];
  recall.q.push(['purchase', payload]);
  window.Recall.purchase?.(payload);
};
