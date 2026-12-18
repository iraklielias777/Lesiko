
import { useCallback, useEffect, useRef } from 'react';
import { useWhisperr } from '@whisperr/react';
import { AuthService } from '../../services/auth-service';
import { useAuthStore } from '../../store/auth-store';
import { supabase } from '../../lib/supabase';
import { User } from '../../types';
import { identifyShopper } from '../../lib/whisperr-identity';

/**
 * Keeps the Zustand auth store aligned with the Supabase session on load
 * and whenever the JWT changes (login, logout, recovery, refresh).
 */
export const AuthBootstrap = () => {
  const login = useAuthStore((s) => s.login);
  const logout = useAuthStore((s) => s.logout);
  const whisperr = useWhisperr();

  /**
   * Shoppers are the audience here; the admin role is the store operator and is
   * deliberately left unidentified.
   */
  const identifiedAccount = useRef<string | null>(null);

  const identifyUser = useCallback((user: User) => {
    if (user.role === 'admin') return;
    identifiedAccount.current = user.id;
    // Always pass email explicitly — session restore is one of the three
    // required identify moments (with signup and login).
    identifyShopper(whisperr, user.id, {
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
    });
  }, [whisperr]);

  // Only a real sign-out of an identified shopper forgets them, once. Supabase
  // also reports SIGNED_OUT in every other open tab, and each reset() starts a
  // new anonymous user; the SDK's shared stored id is gone after the first tab
  // resets, so the other tabs skip it.
  const resetShopper = useCallback(() => {
    const accountId = identifiedAccount.current;
    identifiedAccount.current = null;
    if (!whisperr || !accountId) return;
    let storedId: string | null = null;
    try { storedId = localStorage.getItem('whisperr.user_id'); } catch { /* ignore */ }
    if (storedId !== accountId) return;
    try { whisperr.reset(); } catch { /* analytics must never break the app */ }
  }, [whisperr]);

  useEffect(() => {
    let active = true;

    const sync = async () => {
      try {
        const user = await AuthService.getCurrentUser();
        if (!active) return;
        if (user) {
          login(user);
          identifyUser(user);
        } else {
          logout();
        }
      } catch {
        if (active) logout();
      }
    };

    sync();

    if (!supabase) return () => { active = false; };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) {
        logout();
        if (event === 'SIGNED_OUT') resetShopper();
        return;
      }
      // Defer so getSession inside getCurrentUser sees the new token.
      void AuthService.getCurrentUser().then((user) => {
        if (!active) return;
        if (user) {
          login(user);
          identifyUser(user);
        } else {
          logout();
        }
      });
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [login, logout, identifyUser, resetShopper]);

  return null;
};
