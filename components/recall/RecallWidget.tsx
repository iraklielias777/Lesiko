import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../store/auth-store';
import { ensureRecall, identifyRecall } from '../../lib/recall';
import { track } from '../../lib/analytics';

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
    ensureRecall(i18n.language);
  }, [i18n.language]);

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
      const listener = () => track(analyticsEvent);
      window.addEventListener(browserEvent, listener);
      return () => window.removeEventListener(browserEvent, listener);
    });
    return () => cleanups.forEach(cleanup => cleanup());
  }, []);

  return null;
};
