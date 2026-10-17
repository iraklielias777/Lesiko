import React, { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/auth-store';
import { useCartStore } from '../../store/cart-store';
import { useUIStore } from '../../store/ui-store';
import { track } from '../../lib/analytics';
import {
  completeWelcomeOffer,
  markWelcomeOfferSeen,
  snoozeWelcomeOffer,
  welcomeOfferMayShow,
} from '../../lib/welcome-offer';
import { ASSISTANT_SURFACE_STATE_EVENT } from '../../lib/assistant-overlays';
import { WelcomeOfferModal } from './WelcomeOfferModal';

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
  const { pathname } = useLocation();
  const isAuthenticated = useAuthStore(s => s.isAuthenticated);
  const cartOpen = useCartStore(s => s.isOpen);
  const quickViewOpen = useUIStore(s => s.isQuickViewOpen);
  const [open, setOpen] = useState(false);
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

  const show = useCallback(() => {
    if (!allowed || !welcomeOfferMayShow()) return;
    markWelcomeOfferSeen();
    setOpen(true);
    track('welcome_offer_viewed', { offer: 'WELCOME10', path: pathname });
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
    const timer = window.setTimeout(show, 8000);
    const onScroll = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      if (
        Date.now() - startedAt >= 2500
        && scrollable > 0
        && window.scrollY / scrollable >= 0.35
      ) {
        window.clearTimeout(timer);
        window.removeEventListener('scroll', onScroll);
        show();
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
    }
  }, [isAuthenticated, open]);

  const dismiss = useCallback(() => {
    snoozeWelcomeOffer();
    setOpen(false);
    track('welcome_offer_dismissed', { offer: 'WELCOME10', path: pathname });
  }, [pathname]);

  const complete = useCallback(() => {
    completeWelcomeOffer();
    setOpen(false);
  }, []);

  return <WelcomeOfferModal open={open} onDismiss={dismiss} onComplete={complete} />;
};
