import type { StoreSettings } from '../types';

/** Georgia ships at the domestic rate; every other country uses the international rate. */
export const isGeorgiaCountry = (country?: string | null) =>
  String(country || 'GE').trim().toUpperCase() === 'GE';

export const resolveShippingRate = (
  settings: Pick<StoreSettings, 'shippingRate' | 'internationalShippingRate'>,
  country?: string | null,
) => {
  if (isGeorgiaCountry(country)) {
    return Number(settings.shippingRate) || 0;
  }
  const intl = Number(settings.internationalShippingRate);
  return Number.isFinite(intl) ? intl : Number(settings.shippingRate) || 0;
};
