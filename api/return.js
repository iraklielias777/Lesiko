// Flitt (especially Google Pay / Apple Pay) often returns the shopper with a
// POST. A static host answers that with 405; vercel.json routes those posts
// here. We 303 to a GET of /order-confirmation with order + token so the SPA
// can poll. Prefer the query string we put on response_url; if Flitt dropped
// it, recover from the signed POST body via payments/return-resolve.

const parseBody = async (req) => {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  const type = String(req.headers['content-type'] || '');
  if (type.includes('application/json')) {
    try {
      const parsed = JSON.parse(raw);
      return parsed?.response && typeof parsed.response === 'object' ? parsed.response : parsed;
    } catch {
      return {};
    }
  }
  return Object.fromEntries(new URLSearchParams(raw).entries());
};

const confirmationQuery = (orderId, publicToken) => {
  const params = new URLSearchParams();
  if (orderId) params.set('order', orderId);
  if (publicToken) params.set('token', publicToken);
  const q = params.toString();
  return q ? `?${q}` : '';
};

const resolveFromFlittBody = async (body) => {
  const base = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
  const key =
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    '';
  if (!base || !key) return null;

  const res = await fetch(`${base.replace(/\/+$/, '')}/functions/v1/payments/return-resolve`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: key,
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) return null;
  const json = await res.json().catch(() => null);
  if (!json?.orderId || !json?.publicToken) return null;
  return { orderId: String(json.orderId), publicToken: String(json.publicToken) };
};

export default async function handler(req, res) {
  const raw = typeof req.url === 'string' ? req.url : '/order-confirmation';
  const existing = raw.includes('?') ? raw.slice(raw.indexOf('?') + 1) : '';
  const params = new URLSearchParams(existing);
  let orderId = (params.get('order') || '').trim();
  let publicToken = (params.get('token') || '').trim();

  if ((!orderId || !publicToken) && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const resolved = await resolveFromFlittBody(body);
      if (resolved) {
        orderId = orderId || resolved.orderId;
        publicToken = publicToken || resolved.publicToken;
      }
    } catch {
      // Fall through to whatever query we still have.
    }
  }

  const query = confirmationQuery(orderId, publicToken) || (existing ? `?${existing}` : '');
  res.statusCode = 303;
  res.setHeader('Location', `/order-confirmation${query}`);
  res.setHeader('Cache-Control', 'no-store');
  res.end();
}
