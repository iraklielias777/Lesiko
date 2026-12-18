import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { Percent } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../store/auth-store';
import { useCartStore } from '../../store/cart-store';
import { useUIStore } from '../../store/ui-store';
import { track } from '../../lib/analytics';
import {
  clearWelcomeOfferNudge,
  completeWelcomeOffer,
  markWelcomeOfferSeen,
  snoozeWelcomeOffer,
  welcomeOfferMayShow,
  welcomeOfferNudgeMayShow,
} from '../../lib/welcome-offer';
import { ASSISTANT_SURFACE_STATE_EVENT } from '../../lib/assistant-overlays';
import { WelcomeOfferModal } from './WelcomeOfferModal';

/** Show almost immediately; scroll can still open a touch sooner. */
const AUTO_SHOW_MS = 900;
const SCROLL_READY_MS = 400;

const EXCLUDED = [
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/account',
  '/cart',
  '/checkout',
  '/order-confirmation',
  '/admin',
];

const routeAllowsOffer = (path: string) =>
  !EXCLUDED.some(prefix => path === prefix || path.startsWith(`${prefix}/`));

export const WelcomeOfferGate = () => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const isAuthenticated = useAuthStore(s => s.isAuthenticated);
  const cartOpen = useCartStore(s => s.isOpen);
  const quickViewOpen = useUIStore(s => s.isQuickViewOpen);
  const [open, setOpen] = useState(false);
  const [nudge, setNudge] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);

  const allowed =
    !isAuthenticated
    && !cartOpen
    && !quickViewOpen
    && !assistantOpen
    && routeAllowsOffer(pathname);

  useEffect(() => {
    const onAssistantState = (event: Event) => {
      const active = (event as CustomEvent<{ active?: boolean }>).detail?.active === true;
      setAssistantOpen(active);
      if (active) setOpen(false);
    };
    window.addEventListener(ASSISTANT_SURFACE_STATE_EVENT, onAssistantState);
    return () => window.removeEventListener(ASSISTANT_SURFACE_STATE_EVENT, onAssistantState);
  }, []);

  // Restore the reopen chip after a refresh in the same tab.
  useEffect(() => {
    if (isAuthenticated) {
      clearWelcomeOfferNudge();
      setNudge(false);
      return;
    }
    setNudge(welcomeOfferNudgeMayShow());
  }, [isAuthenticated, pathname]);

  const show = useCallback((source: 'auto' | 'nudge' = 'auto') => {
    if (!allowed) return;
    if (source === 'auto' && !welcomeOfferMayShow()) return;
    markWelcomeOfferSeen();
    clearWelcomeOfferNudge();
    setNudge(false);
    setOpen(true);
    track(source === 'nudge' ? 'welcome_offer_nudge_opened' : 'welcome_offer_viewed', {
      offer: 'WELCOME10',
      path: pathname,
    });
  }, [allowed, pathname]);

  useEffect(() => {
    if (!allowed) {
      // Keep the dialog mounted long enough to show the successful inline
      // registration state. Other route/overlay exclusions still close it.
      if (!(isAuthenticated && open)) setOpen(false);
      return;
    }
    if (!welcomeOfferMayShow()) return;

    const startedAt = Date.now();
    const timer = window.setTimeout(() => show('auto'), AUTO_SHOW_MS);
    const onScroll = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      if (
        Date.now() - startedAt >= SCROLL_READY_MS
        && scrollable > 0
        && window.scrollY / scrollable >= 0.15
      ) {
        window.clearTimeout(timer);
        window.removeEventListener('scroll', onScroll);
        show('auto');
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('scroll', onScroll);
    };
  }, [allowed, isAuthenticated, open, show]);

  useEffect(() => {
    if (isAuthenticated && open) {
      completeWelcomeOffer();
      setNudge(false);
    }
  }, [isAuthenticated, open]);

  const dismiss = useCallback(() => {
    snoozeWelcomeOffer();
    setOpen(false);
    setNudge(true);
    track('welcome_offer_dismissed', { offer: 'WELCOME10', path: pathname });
  }, [pathname]);

  const complete = useCallback(() => {
    completeWelcomeOffer();
    setOpen(false);
    setNudge(false);
  }, []);

  const showNudge = nudge && allowed && !open && typeof document !== 'undefined';

  return (
    <>
      <WelcomeOfferModal open={open} onDismiss={dismiss} onComplete={complete} />
      {showNudge && createPortal(
        <button
          type="button"
          onClick={() => show('nudge')}
          className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-4 z-[150] flex max-w-[min(18rem,calc(100vw-5.5rem))] items-center gap-2.5 rounded-full bg-brand-dark px-3.5 py-2.5 text-left text-white shadow-[0_12px_40px_rgba(20,24,15,0.28)] transition-transform hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green focus-visible:ring-offset-2 motion-safe:animate-slide-in-up sm:left-6"
          aria-label={t('welcomeOffer.nudgeAria')}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-green text-brand-dark">
            <Percent className="h-4 w-4" strokeWidth={2.5} />
          </span>
          <span className="min-w-0">
            <span className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-green">
              10%
            </span>
            <span className="block truncate text-sm font-semibold leading-tight">
              {t('welcomeOffer.nudge')}
            </span>
          </span>
        </button>,
        document.body,
      )}
    </>
  );
};
