import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../store/auth-store';
import { ensureRecall, identifyRecall } from '../../lib/recall';
import { registerRecallCart } from '../../lib/recall-cart';
import { track } from '../../lib/analytics';
import {
  revealRecallDiscovery,
  restoreDiscoverySuppression,
  setAssistantSurfaceOpen,
  setDiscoverySuppressed,
} from '../../lib/assistant-overlays';

const SALES_EVENTS = [
  ['whisperr-sales:ready', 'sales_adviser_ready'],
  ['whisperr-sales:open', 'sales_adviser_open'],
  ['whisperr-sales:cart', 'sales_adviser_cart'],
  ['whisperr-sales:checkout', 'sales_adviser_checkout'],
  ['whisperr-sales:close', 'sales_adviser_close'],
] as const;

export const RecallWidget = () => {
  const { i18n } = useTranslation();
  const isAuthenticated = useAuthStore(s => s.isAuthenticated);

  useEffect(() => {
    registerRecallCart();
    ensureRecall(i18n.language);
  }, [i18n.language]);

  useEffect(() => {
    const bindRecallEvents = () => {
      if (!window.Recall?.on || window.__lesikoRecallEventsBound) return false;
      window.__lesikoRecallEventsBound = true;
      window.Recall.on('opened', () => {
        window.WhisperrSales?.close?.();
        setAssistantSurfaceOpen('sales-adviser', false);
        setDiscoverySuppressed('sales-adviser', false);
        // Chat must be visible even if cart/welcome still hold the Set.
        revealRecallDiscovery();
        setAssistantSurfaceOpen('recall-chat', true);
      });
      window.Recall.on('closed', () => {
        setAssistantSurfaceOpen('recall-chat', false);
        restoreDiscoverySuppression();
      });
      return true;
    };

    if (bindRecallEvents()) return;
    const timer = window.setInterval(() => {
      if (bindRecallEvents()) window.clearInterval(timer);
    }, 200);
    const timeout = window.setTimeout(() => window.clearInterval(timer), 8000);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(timeout);
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    ensureRecall(i18n.language);
    const script = document.querySelector('script[data-recall-widget]');
    const run = () => { identifyRecall().catch(() => undefined); };
    if (window.Recall) {
      run();
      return;
    }
    script?.addEventListener('load', run);
    return () => script?.removeEventListener('load', run);
  }, [isAuthenticated, i18n.language]);

  useEffect(() => {
    const cleanups = SALES_EVENTS.map(([browserEvent, analyticsEvent]) => {
      const listener = () => {
        track(analyticsEvent);
        if (browserEvent === 'whisperr-sales:open') {
          window.Recall?.close?.();
          setAssistantSurfaceOpen('recall-chat', false);
          setDiscoverySuppressed('sales-adviser', true);
          setAssistantSurfaceOpen('sales-adviser', true);
        } else if (browserEvent === 'whisperr-sales:close') {
          setAssistantSurfaceOpen('sales-adviser', false);
          setDiscoverySuppressed('sales-adviser', false);
        }
      };
      window.addEventListener(browserEvent, listener);
      return () => window.removeEventListener(browserEvent, listener);
    });
    return () => cleanups.forEach(cleanup => cleanup());
  }, []);

  return null;
};
