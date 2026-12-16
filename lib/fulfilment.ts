/**
 * When true, a Flitt paid callback books QuickShipper automatically.
 * Keep false until API dispatch is verified end to end; staff book by hand.
 * Mirror in supabase/functions/payments/index.ts (AUTO_DISPATCH_COURIER).
 */
export const AUTO_DISPATCH_COURIER = false;
