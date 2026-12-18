import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './supabase';

type IdentifyClient = {
  identify(externalUserId: string, params?: { traits?: Record<string, unknown>; email?: string; emailOptedIn?: boolean }): void;
} | null | undefined;

type Shopper = {
  email?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  /** True only when the shopper ticked the marketing email box just now. */
  emailOptedIn?: boolean;
};

/**
 * Identify a shopper with the store's own customer id and their email.
 *
 * Lesiko's Whisperr Email permission is Yes: always send `email` when we have
 * it (signup, login, checkout, session restore) so Whisperr can reach them.
 * `emailOptedIn: true` is sent only when the shopper just ticked a marketing
 * box. An unticked box is not an opt-out — sending `false` would overwrite a
 * yes they gave earlier; a purchase or an address on file is never consent.
 */
export const identifyShopper = (client: IdentifyClient, customerId: string, shopper: Shopper) => {
  if (!client || !customerId) return;
  const firstName = shopper.firstName?.trim();
  const email = shopper.email?.trim().toLowerCase();
  // Only an explicit, stored language choice overrides the SDK's device locale.
  let locale: string | null = null;
  try { locale = localStorage.getItem('i18nextLng'); } catch { /* ignore */ }
  try {
    client.identify(customerId, {
      traits: {
        ...(firstName ? { first_name: firstName } : {}),
        ...(locale ? { locale } : {}),
      },
      ...(email ? { email } : {}),
      ...(email && shopper.emailOptedIn === true ? { emailOptedIn: true } : {}),
    });
  } catch { /* analytics must never break the app */ }
};

/** A guest at the checkout contact step: the backend issues their customer id. */
export const identifyGuest = async (client: IdentifyClient, shopper: Shopper) => {
  const email = shopper.email?.trim();
  if (!client || !email || !SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return;
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/analytics/guest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
      },
      body: JSON.stringify({ email, emailOptedIn: shopper.emailOptedIn === true }),
    });
    if (!res.ok) return;
    const { id } = await res.json();
    if (typeof id === 'string') identifyShopper(client, id, shopper);
  } catch { /* analytics must never break the app */ }
};
