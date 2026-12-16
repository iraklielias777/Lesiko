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
    <div className="fixed inset-0 z-[160] flex items-end justify-center sm:items-center sm:p-6">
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
        className="relative grid max-h-[calc(100dvh-0.75rem)] w-full grid-rows-[7.5rem_minmax(0,1fr)] overflow-hidden rounded-t-2xl bg-[#FBFCF8] shadow-[0_28px_80px_rgba(20,24,15,0.30)] motion-safe:animate-scale-in sm:max-h-[min(94dvh,44rem)] sm:max-w-[920px] sm:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)] sm:grid-rows-1 sm:rounded-2xl"
      >
        <div className="relative min-h-0 overflow-hidden bg-[#E8E9E3]">
          <img
            src="/og-still-life.jpg"
            alt=""
            className="absolute inset-0 h-full w-full object-cover object-[50%_58%]"
          />
          <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-brand-dark/65 to-transparent sm:h-44" />
          <div className="absolute bottom-3 left-5 text-white sm:bottom-8 sm:left-8">
            <p className="font-heading text-5xl font-bold leading-none tracking-[-0.04em] sm:text-7xl">10%</p>
            <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/90 sm:text-xs">
              {t('welcomeOffer.firstPurchase')}
            </p>
          </div>
        </div>

        <div className="flex min-h-0 flex-col overflow-y-auto overscroll-contain px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 sm:justify-center sm:px-10 sm:py-10">
          <button
            type="button"
            onClick={onDismiss}
            className="sticky top-0 z-20 -mb-10 ml-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/90 text-brand-dark shadow-[0_4px_18px_rgba(0,0,0,0.12)] transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green focus-visible:ring-offset-2"
            aria-label={t('welcomeOffer.close')}
          >
            <X className="h-5 w-5" />
          </button>
          <div className="flex flex-col gap-6 pr-12">
            <div className="flex flex-col gap-3">
              <h2
                id="welcome-offer-title"
                className="max-w-md font-heading text-[1.7rem] font-bold leading-[1.08] tracking-[-0.035em] text-brand-dark sm:text-[2.25rem] sm:leading-[1.06]"
              >
                {t('welcomeOffer.title')}
              </h2>
              <p id="welcome-offer-description" className="max-w-md text-sm leading-5 text-[#5B6252] sm:text-base sm:leading-6">
                {t('welcomeOffer.description')}
              </p>
            </div>
            <WelcomeOfferRegisterForm onComplete={onComplete} />
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
