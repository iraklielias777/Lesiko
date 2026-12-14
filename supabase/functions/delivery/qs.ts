/**
 * QuickShipper REST client. Field names follow scripts/fixtures/quickshipper/
 * (webhook sample + documented fees query). Live captures overwrite those
 * fixtures; keep this mapper tolerant of PascalCase and camelCase.
 */

const AUTH_URL = (Deno.env.get('QS_AUTH_URL') || 'https://test-auth.quickshipper.ge').replace(/\/+$/, '');
const API_URL = (Deno.env.get('QS_API_URL') || 'https://delivery-test.quickshipper.ge').replace(/\/+$/, '');
const CLIENT_ID = Deno.env.get('QS_CLIENT_ID') || 'DeliveryApiClient';
const CLIENT_SECRET = Deno.env.get('QS_CLIENT_SECRET') || 'DeliveryApiSecret';
const USERNAME = Deno.env.get('QS_USERNAME') || '';
const PASSWORD = Deno.env.get('QS_PASSWORD') || '';

export const qsConfigured = () => !!(USERNAME && PASSWORD);

type TokenCache = { access: string; expiresAt: number };
let tokenCache: TokenCache | null = null;

const pick = (obj: Record<string, unknown> | null | undefined, ...keys: string[]): unknown => {
  if (!obj) return undefined;
  for (const key of keys) {
    if (obj[key] != null && obj[key] !== '') return obj[key];
    const found = Object.keys(obj).find(k => k.toLowerCase() === key.toLowerCase());
    if (found && obj[found] != null && obj[found] !== '') return obj[found];
  }
  return undefined;
};

export const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;

export const asNum = (value: unknown): number | null => {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const unwrap = (body: unknown): Record<string, unknown> => {
  const root = asRecord(body) || {};
  const nested = asRecord(root.data) || asRecord(root.result) || asRecord(root.Result) || asRecord(root.order) || asRecord(root.Order);
  return nested ? { ...root, ...nested } : root;
};

const findArray = (body: unknown, ...names: string[]): unknown[] => {
  const root = asRecord(body);
  if (!root) return [];
  for (const name of names) {
    const hit = pick(root, name);
    if (Array.isArray(hit)) return hit;
  }
  for (const value of Object.values(root)) {
    if (Array.isArray(value) && value.some(item => item && typeof item === 'object')) return value;
  }
  return [];
};

export class QsError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.name = 'QsError';
    this.status = status;
  }
}

const requestToken = async (): Promise<string> => {
  if (!qsConfigured()) throw new QsError('QuickShipper is not configured', 503);
  const now = Date.now();
  if (tokenCache && tokenCache.expiresAt - 60_000 > now) return tokenCache.access;

  const basic = btoa(`${CLIENT_ID}:${CLIENT_SECRET}`);
  const res = await fetch(`${AUTH_URL}/connect/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'password',
      scope: 'DeliveryApi',
      username: USERNAME,
      password: PASSWORD,
    }),
  });
  const json = await res.json().catch(() => ({}));
  const access = String(pick(asRecord(json) || {}, 'access_token', 'accessToken') || '');
  if (!res.ok || !access) {
    throw new QsError('Could not authenticate with the courier service', 503);
  }
  const expiresIn = asNum(pick(asRecord(json) || {}, 'expires_in', 'expiresIn')) ?? 3600;
  tokenCache = { access, expiresAt: now + expiresIn * 1000 };
  return access;
};

const qsFetch = async (path: string, init: RequestInit = {}): Promise<unknown> => {
  const token = await requestToken();
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
  const json = await res.json().catch(() => ({}));
  const root = asRecord(json) || {};
  const ok = root.success !== false && root.Success !== false && res.ok;
  if (!ok) {
    const message = String(
      pick(root, 'userMessage', 'UserMessage', 'developerMessage', 'DeveloperMessage', 'message') ||
        `Courier request failed (${res.status})`,
    );
    throw new QsError(message, res.status >= 400 && res.status < 500 ? res.status : 502);
  }
  return json;
};

export interface Pickup {
  address: string;
  city: string;
  lat: number;
  lng: number;
  name: string;
  phone: string;
  comment: string;
  parcelDimensionId?: number;
}

export interface Dropoff {
  address: string;
  city: string;
  lat: number;
  lng: number;
  comment: string;
  name: string;
  phone: string;
}

export interface QsProviderQuote {
  providerId: number;
  providerName: string;
  logoUrl?: string;
  fee: number;
  etaMinutes?: number;
  hasWeight: boolean;
  parcelDimensionId?: number;
  providerFeeId?: string;
}

const mapProvider = (raw: unknown): QsProviderQuote | null => {
  const row = asRecord(raw);
  if (!row) return null;
  const id = asNum(pick(row, 'providerId', 'ProviderId', 'id', 'Id'));
  const prices = Array.isArray(row.prices) ? row.prices : Array.isArray(row.Prices) ? row.Prices : [];
  const firstPrice = asRecord(prices[0]);
  const fee = asNum(pick(row, 'fee', 'Fee', 'serviceFee', 'ServiceFee', 'orderPrice', 'OrderPrice', 'price', 'Price'))
    ?? (firstPrice ? asNum(pick(firstPrice, 'amount', 'Amount')) : null)
    ?? asNum(pick(row, 'minPrice', 'MinPrice'));
  if (id == null || fee == null || fee < 0) return null;
  const name = String(pick(row, 'providerName', 'ProviderName', 'name', 'Name') || 'Courier');
  const logo = pick(row, 'logoUrl', 'LogoUrl', 'providerLogoUrl', 'ProviderLogoUrl');
  const eta = asNum(pick(row, 'approximateDeliveryMin', 'ApproximateDeliveryMin', 'etaMinutes'))
    ?? (firstPrice ? asNum(pick(firstPrice, 'timeEstimateMinutes', 'TimeEstimateMinutes')) : null);
  const hasWeight = Boolean(pick(row, 'hasWeight', 'HasWeight'));
  const parcel = asNum(pick(row, 'parcelDimensionId', 'ParcelDimensionId', 'parcelDimensionsId', 'ParcelDimensionsId'));
  const feeId = firstPrice ? pick(firstPrice, 'id', 'Id') : undefined;
  return {
    providerId: id,
    providerName: name,
    logoUrl: typeof logo === 'string' && logo ? logo : undefined,
    fee: Math.round(fee * 100) / 100,
    etaMinutes: eta != null && eta > 0 ? Math.round(eta) : undefined,
    hasWeight,
    parcelDimensionId: parcel ?? undefined,
    providerFeeId: feeId != null && String(feeId) !== '' ? String(feeId) : undefined,
  };
};

export const getFees = async (from: Pickup, to: Dropoff): Promise<QsProviderQuote[]> => {
  const params = new URLSearchParams({
    FromStreetName: from.address,
    FromCityName: from.city,
    FromLatitude: String(from.lat),
    FromLongitude: String(from.lng),
    ToStreetName: to.address,
    ToCityName: to.city,
    ToLatitude: String(to.lat),
    ToLongitude: String(to.lng),
  });
  const json = await qsFetch(`/v1/order/fees?${params}`);
  const rows = findArray(json, 'providers', 'Providers', 'fees', 'Fees', 'data');
  const quotes = rows.map(mapProvider).filter((q): q is QsProviderQuote => !!q);

  for (const quote of quotes) {
    if (!quote.hasWeight || quote.parcelDimensionId) continue;
    if (from.parcelDimensionId) {
      quote.parcelDimensionId = from.parcelDimensionId;
      continue;
    }
    try {
      const weightParams = new URLSearchParams({
        FromLatitude: String(from.lat),
        FromLongitude: String(from.lng),
        ToLatitude: String(to.lat),
        ToLongitude: String(to.lng),
        ProviderId: String(quote.providerId),
      });
      const weights = await qsFetch(`/v1/Order/weights?${weightParams}`);
      const options = findArray(weights, 'weights', 'Weights', 'data');
      const first = asRecord(options[0]);
      const id = first ? asNum(pick(first, 'parcelDimensionId', 'ParcelDimensionId', 'parcelDimensionsId', 'ParcelDimensionsId', 'id', 'Id')) : null;
      if (id != null) quote.parcelDimensionId = id;
    } catch (err) {
      console.error('QS weights failed', err);
    }
  }

  return quotes;
};

export interface CreatedShipment {
  id: number;
  orderNo?: string;
  status?: string;
  trackingUrl?: string;
}

const mapCreated = (json: unknown): CreatedShipment | null => {
  const root = unwrap(json);
  const id = asNum(pick(root, 'id', 'Id', 'orderId', 'OrderId'));
  if (id == null) return null;
  const tracking = pick(root, 'trackingUrl', 'TrackingUrl');
  const status = pick(root, 'status', 'Status');
  const orderNo = pick(root, 'orderNo', 'OrderNo');
  return {
    id,
    orderNo: typeof orderNo === 'string' ? orderNo : undefined,
    status: typeof status === 'string' ? status : undefined,
    trackingUrl: typeof tracking === 'string' ? tracking : undefined,
  };
};

export const splitPhone = (raw: string): { prefix: string; number: string } => {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('995') && digits.length > 9) {
    return { prefix: '995', number: digits.slice(3) };
  }
  if (digits.startsWith('0') && digits.length >= 9) {
    return { prefix: '995', number: digits.slice(1) };
  }
  return { prefix: '995', number: digits };
};

const phonePrefix = (raw: string): { prefix: string; number: string } => {
  const split = splitPhone(raw);
  const prefix = split.prefix.startsWith('+') ? split.prefix : `+${split.prefix}`;
  return { prefix, number: split.number };
};

const party = (input: { address: string; city: string; lat: number; lng: number; comment: string; name: string; phone: string }) => {
  const phone = phonePrefix(input.phone);
  return {
    address: input.address,
    longitude: input.lng,
    latitude: input.lat,
    addressComment: input.comment || '',
    name: input.name,
    phonePrefix: phone.prefix,
    phone: phone.number,
    city: input.city,
    country: 'Georgia',
  };
};

export const createDraftOrder = async (input: {
  pickup: Pickup;
  dropoff: Dropoff;
  providerId: number;
  providerFeeId?: string;
  parcelDimensionId?: number;
  comment: string;
}): Promise<CreatedShipment> => {
  const body: Record<string, unknown> = {
    carDelivery: false,
    comment: input.comment,
    dropOffInfo: party(input.dropoff),
    pickUpInfo: party(input.pickup),
    provider: {
      providerId: input.providerId,
      ...(input.providerFeeId ? { providerFeeId: input.providerFeeId } : {}),
    },
  };
  if (input.parcelDimensionId != null) body.parcelDimensionId = String(input.parcelDimensionId);

  const json = await qsFetch('/v1/order', { method: 'POST', body: JSON.stringify(body) });
  const created = mapCreated(json);
  if (!created) throw new QsError('Courier did not return a shipment id');
  return created;
};

export const confirmOrder = async (orderId: number): Promise<{ status?: string; trackingUrl?: string }> => {
  const json = await qsFetch('/v1/order/confirm', {
    method: 'POST',
    body: JSON.stringify({ orderId: String(orderId) }),
  });
  const root = unwrap(json);
  const status = String(pick(root, 'orderStatus', 'OrderStatus', 'status', 'Status') || '');
  const tracking = pick(root, 'trackingUrl', 'TrackingUrl', 'trackingNumber', 'TrackingNumber');
  if (status === 'Cancelled') {
    throw new QsError('Courier rejected the shipment');
  }
  return {
    status: status || undefined,
    trackingUrl: typeof tracking === 'string' ? tracking : undefined,
  };
};

export const setOrderStatus = async (orderId: number, status: string): Promise<void> => {
  await qsFetch('/v1/order/status', {
    method: 'POST',
    body: JSON.stringify({ orderId: String(orderId), status }),
  });
};

export const getOrder = async (orderId: number): Promise<CreatedShipment | null> => {
  const json = await qsFetch(`/v1/order?orderId=${orderId}`);
  return mapCreated(json);
};

export const registerWebhook = async (callBackUrl: string, maxRetryCount = 5): Promise<void> => {
  await qsFetch('/v1/webhook', {
    method: 'POST',
    body: JSON.stringify({
      callBackUrl,
      maxRetryCount,
      type: 'OrderStatusChange',
    }),
  });
};

export interface GeoPoint {
  lat: number;
  lng: number;
}

const GEO_HEADERS = {
  Accept: 'application/json',
  'User-Agent': 'LesikoCosmetics/1.0 (support@lesiko.ge)',
};

const inGeorgia = (lat: number, lng: number) =>
  lat >= 41.05 && lat <= 43.6 && lng >= 39.95 && lng <= 46.75;

/** A few spellings of one typed street. House numbers typed first are moved to the end. */
export const geocodeQueries = (query: string): string[] => {
  const q = query.replace(/\s+/g, ' ').trim();
  if (!q) return [];
  const variants = [q];
  const lead = q.match(/^(\d+[a-zA-Z]?)\s+([^,]+)(.*)$/);
  if (lead) variants.push(`${lead[2].trim()} ${lead[1]}${lead[3]}`);
  const expanded = q
    .replace(/\bst\.?\b/gi, 'street')
    .replace(/\bave\.?\b/gi, 'avenue')
    .replace(/\bstr\.?\b/gi, 'street');
  if (expanded.toLowerCase() !== q.toLowerCase()) variants.push(expanded);
  // Shoppers type the avenue without the first name. The short form matches a different street.
  if (/rustaveli/i.test(q) && !/shota/i.test(q)) variants.push(q.replace(/rustaveli/i, 'Shota Rustaveli'));
  if (/chavchavadze/i.test(q) && !/ilia/i.test(q)) variants.push(q.replace(/chavchavadze/i, 'Ilia Chavchavadze'));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of variants) {
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out.slice(0, 4);
};

/** Photon hit with a street or house number inside Georgia. A city-only hit is not a dropoff. */
export const pointFromPhoton = (feature: unknown): GeoPoint | null => {
  const row = asRecord(feature);
  if (!row) return null;
  const props = asRecord(row.properties);
  const geom = asRecord(row.geometry);
  const coords = Array.isArray(geom?.coordinates) ? geom.coordinates : [];
  const lng = asNum(coords[0]);
  const lat = asNum(coords[1]);
  if (lat == null || lng == null || !inGeorgia(lat, lng)) return null;
  const country = String(pick(props, 'countrycode', 'countryCode') || '').toUpperCase();
  if (country && country !== 'GE') return null;
  const street = String(pick(props, 'street') || '').trim();
  const house = String(pick(props, 'housenumber', 'houseNumber') || '').trim();
  if (!street && !house) return null;
  return { lat, lng };
};

const readJson = async (url: string): Promise<{ ok: boolean; status: number; json: unknown }> => {
  const res = await fetch(url, { headers: GEO_HEADERS });
  const json = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, json };
};

const googlePoint = async (query: string, key: string): Promise<GeoPoint | null> => {
  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(query)}&region=ge&components=${encodeURIComponent('country:GE')}&key=${encodeURIComponent(key)}`;
  const { ok, json } = await readJson(url);
  if (!ok) return null;
  const results = Array.isArray(asRecord(json)?.results) ? asRecord(json)!.results as unknown[] : [];
  const loc = asRecord(asRecord(asRecord(results[0])?.geometry)?.location);
  const lat = asNum(loc?.lat);
  const lng = asNum(loc?.lng);
  if (lat == null || lng == null || !inGeorgia(lat, lng)) return null;
  return { lat, lng };
};

const arcgisSearch = async (query: string): Promise<GeoPoint | null> => {
  const url = `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?f=json&maxLocations=3&countryCode=GE&outFields=${encodeURIComponent('Addr_type,AddNum')}&singleLine=${encodeURIComponent(query)}`;
  const { ok, status, json } = await readJson(url);
  if (!ok) {
    console.error('arcgis miss', status);
    return null;
  }
  const candidates = Array.isArray(asRecord(json)?.candidates) ? asRecord(json)!.candidates as unknown[] : [];
  let best: { score: number; point: GeoPoint } | null = null;
  for (const raw of candidates) {
    const row = asRecord(raw);
    if (!row) continue;
    const score = asNum(row.score) ?? 0;
    if (score < 85) continue;
    const attrs = asRecord(row.attributes);
    const kind = String(pick(attrs, 'Addr_type', 'addr_type') || '');
    if (kind && kind !== 'PointAddress' && kind !== 'StreetAddress') continue;
    const loc = asRecord(row.location);
    const lat = asNum(loc?.y);
    const lng = asNum(loc?.x);
    if (lat == null || lng == null || !inGeorgia(lat, lng)) continue;
    if (!best || score > best.score) best = { score, point: { lat, lng } };
  }
  return best?.point ?? null;
};

export const geocode = async (query: string): Promise<GeoPoint | null> => {
  const queries = geocodeQueries(query);
  if (queries.length === 0) return null;

  // Photon and Nominatim answer a browser and refuse this function's host.
  // Google is used when GOOGLE_GEOCODING_KEY is set. Otherwise ArcGIS resolves the street.
  const googleKey = (Deno.env.get('GOOGLE_GEOCODING_KEY') || '').trim();
  if (googleKey) {
    const google = await googlePoint(queries[0], googleKey);
    if (google) return google;
  }

  for (const variant of queries) {
    const hit = await arcgisSearch(variant);
    if (hit) return hit;
  }
  console.error('geocode missed', queries[0]);
  return null;
};
