import { ShippingQuote } from '../types';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, supabase } from '../lib/supabase';

export interface CourierQuoteOption {
  providerId: number;
  providerName: string;
  logoUrl?: string;
  fee: number;
  etaMinutes?: number;
  parcelDimensionId?: number;
  providerFeeId?: string;
}

export interface QuoteResponse {
  configured: boolean;
  quotes: CourierQuoteOption[];
  lat?: number;
  lng?: number;
  fromLat?: number;
  fromLng?: number;
  fallbackFee?: number;
  error?: string;
  errorCode?: string;
}

const deliveryUrl = (path: string) => `${SUPABASE_URL}/functions/v1/delivery${path}`;

async function invokeDelivery<T>(
  path: string,
  body: Record<string, unknown>,
  authed = false,
): Promise<T> {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    throw new Error('Supabase is not configured');
  }

  let bearer = SUPABASE_PUBLISHABLE_KEY;
  if (authed && supabase) {
    const { data } = await supabase.auth.getSession();
    bearer = data.session?.access_token || SUPABASE_PUBLISHABLE_KEY;
  }

  const res = await fetch(deliveryUrl(path), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${bearer}`,
    },
    body: JSON.stringify(body),
  });

  const json = await res.json().catch(() => ({}));
  if (res.status === 422) return json as T;
  if (!res.ok) {
    throw new Error((json as { error?: string }).error || 'Delivery request failed');
  }
  return json as T;
}

const inGeorgia = (lat: number, lng: number) =>
  lat >= 41.05 && lat <= 43.6 && lng >= 39.95 && lng <= 46.75;

/** Browser lookup. Photon allows the shop site and refuses the server. */
export async function geocodeDropoff(query: string): Promise<{ lat: number; lng: number } | null> {
  const q = query.trim();
  if (!q) return null;
  try {
    const url = `https://photon.komoot.io/api/?limit=5&lang=en&lat=41.715&lon=44.827&q=${encodeURIComponent(q)}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    const features = Array.isArray(json?.features) ? json.features : [];
    let streetOnly: { lat: number; lng: number } | null = null;
    for (const feature of features) {
      const coords = feature?.geometry?.coordinates;
      const lng = Number(coords?.[0]);
      const lat = Number(coords?.[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || !inGeorgia(lat, lng)) continue;
      const country = String(feature?.properties?.countrycode || '').toUpperCase();
      if (country && country !== 'GE') continue;
      const street = String(feature?.properties?.street || '').trim();
      const house = String(feature?.properties?.housenumber || '').trim();
      if (!street && !house) continue;
      const point = { lat, lng };
      if (house) return point;
      if (!streetOnly) streetOnly = point;
    }
    return streetOnly;
  } catch {
    return null;
  }
}

export const DeliveryService = {
  quote: (input: {
    address1: string;
    address2?: string;
    city: string;
    lat?: number;
    lng?: number;
  }) => invokeDelivery<QuoteResponse>('/quote', input),

  dispatch: (orderId: string) =>
    invokeDelivery<{ ok: boolean; error?: string }>('/dispatch', { orderId }, true),

  refresh: (orderId: string) =>
    invokeDelivery<{ ok: boolean; error?: string; qsStatus?: string; trackingUrl?: string }>(
      '/refresh',
      { orderId },
      true,
    ),

  cancel: (orderId: string) =>
    invokeDelivery<{ ok: boolean; error?: string; skipped?: boolean }>('/cancel', { orderId }, true),

  toSnapshot: (
    option: CourierQuoteOption,
    coords: { lat: number; lng: number; fromLat: number; fromLng: number },
  ): ShippingQuote => ({
    source: 'quickshipper',
    providerId: option.providerId,
    providerName: option.providerName,
    logoUrl: option.logoUrl,
    fee: option.fee,
    etaMinutes: option.etaMinutes,
    parcelDimensionId: option.parcelDimensionId,
    providerFeeId: option.providerFeeId,
    fromLat: coords.fromLat,
    fromLng: coords.fromLng,
    toLat: coords.lat,
    toLng: coords.lng,
    quotedAt: new Date().toISOString(),
  }),

  fallbackSnapshot: (fee: number): ShippingQuote => ({
    source: 'fallback',
    fee,
    quotedAt: new Date().toISOString(),
  }),
};
