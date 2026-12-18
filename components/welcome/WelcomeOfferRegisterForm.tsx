import React, { useRef, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation, Trans } from 'react-i18next';
import { AuthService } from '../../services/auth-service';
import { useAuthStore } from '../../store/auth-store';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { track } from '../../lib/analytics';
import { WhisperrEvents } from '../../whisperr-events';
import { useWhisperr } from '@whisperr/react';
import { identifyShopper } from '../../lib/whisperr-identity';
import { identifyRecall } from '../../lib/recall';

interface Props {
  onComplete: () => void;
}

type SuccessState = 'signed-in' | 'confirm-email' | null;

export const WelcomeOfferRegisterForm: React.FC<Props> = ({ onComplete }) => {
  const { t } = useTranslation();
  const login = useAuthStore(s => s.login);
  const whisperr = useWhisperr();
  const [firstName, setFirstName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState<SuccessState>(null);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const started = useRef(false);

  const noteStarted = () => {
    if (started.current) return;
    started.current = true;
    track('welcome_offer_register_started', { offer: 'WELCOME10' });
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (password.length < 8) {
      setError(t('auth.passwordTooShort'));
      return;
    }
    if (!phone.trim()) {
      setError(t('welcomeOffer.phoneRequired'));
      return;
    }
    if (!marketingOptIn) {
      setError(t('welcomeOffer.marketingRequired'));
      return;
    }
    setLoading(true);
    try {
      const result = await AuthService.register({
        firstName: firstName.trim(),
        lastName: '',
        email: email.trim(),
        phone: phone.trim(),
        password,
        marketingEmailOptIn: true,
        marketingSmsOptIn: true,
      });
      if (result.isNewAccount) {
        identifyShopper(whisperr, result.user.id, {
          email: result.user.email || email.trim(),
          firstName: firstName.trim(),
          emailOptedIn: true,
        });
      }
      if (result.hasSession) {
        login(result.user);
        // Recall needs a session JWT; identify as soon as the account is live.
        void identifyRecall();
        WhisperrEvents.accountCreated({
          accountCreationDate: result.user.createdAt ?? null,
          skinType: result.user.skinType ?? null,
          signupMethod: 'welcome_offer',
        });
        track('welcome_offer_registration_succeeded', { offer: 'WELCOME10' });
        setSuccess('signed-in');
      } else {
        WhisperrEvents.accountAwaitingEmailConfirmation({
          confirmationRequired: true,
          registrationOutcome: 'awaiting_email_confirmation',
        });
        track('welcome_offer_confirmation_required', { offer: 'WELCOME10' });
        setSuccess('confirm-email');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('auth.registerFailed'));
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="flex flex-col justify-center gap-5 py-2" aria-live="polite">
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-green text-brand-dark">
          <Check className="h-5 w-5" strokeWidth={2.5} />
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="font-heading text-xl font-bold tracking-[-0.025em] text-brand-dark sm:text-2xl">
            {success === 'signed-in'
              ? t('welcomeOffer.successTitle')
              : t('auth.checkEmailTitle')}
          </h3>
          <p className="text-sm leading-6 text-[#5B6252]">
            {success === 'signed-in'
              ? t('welcomeOffer.successBody')
              : t('auth.checkEmailBody', { email })}
          </p>
        </div>
        <Button
          type="button"
          onClick={onComplete}
          className="w-full text-brand-dark"
          rightIcon={<ArrowRight className="h-4 w-4" />}
        >
          {t('welcomeOffer.startShopping')}
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={submit}
      onFocus={noteStarted}
      className="flex flex-col gap-3.5 [&_label]:mb-1.5"
    >
      {error && (
        <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm leading-5 text-red-700">
          {error}
        </div>
      )}
      <Input
        label={t('checkout.firstName')}
        value={firstName}
        onChange={event => setFirstName(event.target.value)}
        autoComplete="given-name"
        required
        className="h-11 rounded-xl"
      />
      <Input
        label={t('checkout.email')}
        type="email"
        value={email}
        onChange={event => setEmail(event.target.value)}
        autoComplete="email"
        required
        className="h-11 rounded-xl"
      />
      <Input
        label={t('checkout.phone')}
        type="tel"
        value={phone}
        onChange={event => setPhone(event.target.value)}
        autoComplete="tel"
        required
        className="h-11 rounded-xl"
      />
      <Input
        label={t('auth.password')}
        type="password"
        value={password}
        onChange={event => setPassword(event.target.value)}
        autoComplete="new-password"
        minLength={8}
        required
        className="h-11 rounded-xl"
      />
      <label className="flex items-start gap-2.5 rounded-xl bg-[#F4F6EF] px-3.5 py-3 text-xs leading-5 text-[#5B6252]">
        <input
          type="checkbox"
          name="marketingOptIn"
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-brand-green focus:ring-brand-green"
          checked={marketingOptIn}
          onChange={event => setMarketingOptIn(event.target.checked)}
        />
        <span>{t('welcomeOffer.marketingOptIn')}</span>
      </label>
      <p className="text-[11px] leading-4 text-[#6C7364]">
        <Trans
          i18nKey="welcomeOffer.legal"
          components={{
            terms: <Link to="/terms" className="underline decoration-[#A8B09A] underline-offset-2 hover:text-brand-dark" />,
            privacy: <Link to="/privacy" className="underline decoration-[#A8B09A] underline-offset-2 hover:text-brand-dark" />,
          }}
        />
      </p>
      <Button
        type="submit"
        isLoading={loading}
        className="h-11 w-full text-brand-dark"
        rightIcon={<ArrowRight className="h-4 w-4" />}
      >
        {t('welcomeOffer.createAccount')}
      </Button>
      <p className="text-center text-sm text-[#5B6252]">
        {t('auth.alreadyHaveAccount')}{' '}
        <Link to="/login" className="font-semibold text-brand-dark underline decoration-brand-green underline-offset-4">
          {t('auth.signIn')}
        </Link>
      </p>
    </form>
  );
};
