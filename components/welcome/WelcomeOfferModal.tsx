import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { setDiscoverySuppressed } from '../../lib/assistant-overlays';
import { WelcomeOfferRegisterForm } from './WelcomeOfferRegisterForm';

interface Props {
  open: boolean;
  onDismiss: () => void;
  onComplete: () => void;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export const WelcomeOfferModal: React.FC<Props> = ({ open, onDismiss, onComplete }) => {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.body.classList.add('lesiko-welcome-offer-open');
    window.WhisperrSales?.close?.();
    window.Recall?.close?.();
    setDiscoverySuppressed('welcome-offer', true);

    const timer = window.setTimeout(() => {
      dialogRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus({
        preventScroll: true,
      });
    }, 40);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onDismiss();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const nodes = [...dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)]
        .filter(node => node.offsetParent !== null);
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = oldOverflow;
      document.body.classList.remove('lesiko-welcome-offer-open');
      setDiscoverySuppressed('welcome-offer', false);
      previous?.focus();
    };
  }, [open, onDismiss]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[160] flex items-end justify-center sm:items-center sm:p-4">
      <button
        type="button"
        className="absolute inset-0 cursor-default bg-brand-dark/55 backdrop-blur-[2px] motion-safe:animate-fade-in"
        onClick={onDismiss}
        aria-label={t('welcomeOffer.close')}
        tabIndex={-1}
      />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-offer-title"
        aria-describedby="welcome-offer-description"
        className="relative flex max-h-[min(100dvh,100svh)] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-[0_28px_80px_rgba(20,24,15,0.30)] motion-safe:animate-scale-in sm:max-h-[min(92dvh,36rem)] sm:max-w-[26rem] sm:rounded-2xl"
      >
        <div className="relative shrink-0 overflow-hidden bg-brand-dark px-5 pb-4 pt-5 text-white sm:px-7 sm:pb-5 sm:pt-6">
          <button
            type="button"
            onClick={onDismiss}
            className="absolute right-3 top-3 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green focus-visible:ring-offset-2 focus-visible:ring-offset-brand-dark"
            aria-label={t('welcomeOffer.close')}
          >
            <X className="h-4 w-4" />
          </button>
          <p className="font-heading text-[2.75rem] font-bold leading-none tracking-[-0.04em] text-brand-green sm:text-5xl">
            10%
          </p>
          <p className="mt-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/75">
            {t('welcomeOffer.firstPurchase')}
          </p>
          <h2
            id="welcome-offer-title"
            className="mt-3 max-w-[18rem] font-heading text-[1.45rem] font-bold leading-[1.12] tracking-[-0.03em] sm:text-[1.65rem]"
          >
            {t('welcomeOffer.title')}
          </h2>
          <p id="welcome-offer-description" className="mt-2 max-w-[22rem] text-sm leading-5 text-white/80">
            {t('welcomeOffer.description')}
          </p>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 sm:px-7 sm:pb-7 sm:pt-5">
          <WelcomeOfferRegisterForm onComplete={onComplete} />
        </div>
      </div>
    </div>,
    document.body,
  );
};
