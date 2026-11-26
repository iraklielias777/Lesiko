
import { useCallback, useEffect } from 'react';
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
  const identifyUser = useCallback((user: User) => {
    if (user.role === 'admin') return;
    identifyShopper(whisperr, user.id, user);
  }, [whisperr]);

  // Only a real sign-out forgets the shopper. Resetting on every signed-out
  // page load would also drop a guest identified at checkout.
  const resetShopper = useCallback(() => {
    if (!whisperr) return;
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
