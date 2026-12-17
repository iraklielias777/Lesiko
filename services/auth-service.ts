
import { User } from '../types';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, supabase } from '../lib/supabase';
import { WhisperrEvents } from '../whisperr-events';

const mapProfile = (authUser: { id: string; email?: string | null }, profile: any | null): User => ({
  id: authUser.id,
  email: authUser.email || '',
  firstName: profile?.first_name || 'User',
  lastName: profile?.last_name || '',
  phone: profile?.phone || undefined,
  skinType: profile?.skin_type,
  role: (profile?.role as User['role']) || 'customer',
  createdAt: profile?.created_at || undefined,
});

const fetchProfile = async (userId: string) => {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  if (error) console.warn('Profile fetch error:', error);
  return data;
};

type MarketingConsentSource = 'signup' | 'checkout';

/** The server records the opt-in and reports it to Whisperr once per channel. */
const reportMarketingConsent = async (
  source: MarketingConsentSource,
  userId: string,
  channels: Array<'email' | 'sms'>,
  accessToken?: string,
) => {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY || channels.length === 0) return;
  try {
    await fetch(`${SUPABASE_URL}/functions/v1/analytics/marketing-consent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${accessToken || SUPABASE_PUBLISHABLE_KEY}`,
      },
      body: JSON.stringify({ source, userId, channels }),
    });
  } catch { /* analytics must never break the app */ }
};

export type RegisterInput = Partial<User> & {
  password: string;
  phone?: string;
  marketingEmailOptIn?: boolean;
  marketingSmsOptIn?: boolean;
};

export const AuthService = {
  login: async (email: string, password: string): Promise<User> => {
    if (!supabase) throw new Error('Supabase is not configured');
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (!data.user) throw new Error('Sign in failed');

    const profile = await fetchProfile(data.user.id);
    return mapProfile(data.user, profile);
  },

  register: async (
    data: RegisterInput,
  ): Promise<{ user: User; hasSession: boolean; isNewAccount: boolean }> => {
    if (!supabase) throw new Error('Supabase is not configured');
    const now = new Date().toISOString();
    const phone = data.phone?.trim() || '';
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email: data.email!,
      password: data.password,
      options: {
        data: {
          firstName: data.firstName,
          lastName: data.lastName,
          skinType: data.skinType,
          ...(phone ? { phone } : {}),
          ...(data.marketingEmailOptIn ? { marketingEmailOptInAt: now } : {}),
          ...(data.marketingSmsOptIn ? { marketingSmsOptInAt: now } : {}),
        },
      },
    });

    if (authError) throw authError;
    if (!authData.user) throw new Error('Signup failed');
    const isNewAccount = (authData.user.identities?.length ?? 1) > 0;
    if (isNewAccount) {
      const channels: Array<'email' | 'sms'> = [];
      if (data.marketingEmailOptIn) channels.push('email');
      if (data.marketingSmsOptIn) channels.push('sms');
      if (channels.length) {
        void reportMarketingConsent('signup', authData.user.id, channels, authData.session?.access_token);
      }
    }

    const profile = await fetchProfile(authData.user.id);
    return {
      user: mapProfile(authData.user, profile || {
        first_name: data.firstName,
        last_name: data.lastName,
        skin_type: data.skinType,
        phone,
        role: 'customer',
      }),
      hasSession: !!authData.session,
      // An already-registered email comes back as a placeholder user with no identities.
      isNewAccount,
    };
  },

  requestPasswordReset: async (email: string): Promise<void> => {
    if (!supabase) throw new Error('Supabase is not configured');
    const redirectTo = `${window.location.origin}/reset-password`;
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
    if (error) throw error;
    // Only after the reset mail was accepted by the auth provider.
    WhisperrEvents.passwordResetRequested();
  },

  updatePassword: async (password: string): Promise<void> => {
    if (!supabase) throw new Error('Supabase is not configured');
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
  },

  updateProfile: async (userId: string, updates: Partial<User>): Promise<void> => {
    if (!supabase) return;
    const { error } = await supabase
      .from('profiles')
      .update({
        first_name: updates.firstName,
        last_name: updates.lastName,
        skin_type: updates.skinType,
        ...(updates.phone !== undefined ? { phone: updates.phone } : {}),
      })
      .eq('id', userId);

    if (error) throw error;
  },

  logout: async (): Promise<void> => {
    if (!supabase) return;
    // Tracked while the shopper is still identified; the SIGNED_OUT handler
    // in AuthBootstrap resets the SDK afterwards.
    WhisperrEvents.userLoggedOut();
    await supabase.auth.signOut();
  },

  /** A signed-in shopper ticked the marketing email box at checkout. */
  recordMarketingOptIn: async (): Promise<void> => {
    if (!supabase) return;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user || session.user.user_metadata?.marketingEmailOptInAt) return;
    await reportMarketingConsent('checkout', session.user.id, ['email'], session.access_token);
  },

  getCurrentUser: async (): Promise<User | null> => {
    if (!supabase) return null;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return null;

    const profile = await fetchProfile(session.user.id);
    return mapProfile(session.user, profile);
  },
};
