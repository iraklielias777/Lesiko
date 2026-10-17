import { supabase } from '../lib/supabase';

export interface WelcomeOfferStatus {
  eligible: boolean;
  discountPercent: number;
  discountCode: string;
}

const NONE: WelcomeOfferStatus = {
  eligible: false,
  discountPercent: 10,
  discountCode: 'WELCOME10',
};

export const WelcomeOfferService = {
  getStatus: async (): Promise<WelcomeOfferStatus> => {
    if (!supabase) return NONE;
    const { data, error } = await supabase.rpc('get_welcome_offer_status');
    if (error) {
      console.warn('Welcome offer status unavailable:', error.message);
      return NONE;
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return NONE;
    return {
      eligible: !!row.eligible,
      discountPercent: Number(row.discount_percent || 10),
      discountCode: row.discount_code || 'WELCOME10',
    };
  },
};
