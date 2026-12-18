/** Bumped when the offer dialog’s consent/UX contract changes so snoozed guests see it again. */
const VERSION = '2';
const DISMISSED_KEY = 'lesiko-welcome-offer-dismissed';
const SESSION_KEY = 'lesiko-welcome-offer-seen';
const NUDGE_KEY = 'lesiko-welcome-offer-nudge';
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

type Dismissal = { version: string; at: number; completed?: boolean };

const readDismissal = (): Dismissal | null => {
  try {
    const value = JSON.parse(localStorage.getItem(DISMISSED_KEY) || 'null');
    return value && value.version === VERSION ? value : null;
  } catch {
    return null;
  }
};

/** Auto-popup once per session unless the guest finished or is still in a snooze. */
export const welcomeOfferMayShow = (): boolean => {
  try {
    if (sessionStorage.getItem(SESSION_KEY) === VERSION) return false;
  } catch {
    /* private browsing can disable storage */
  }
  const dismissed = readDismissal();
  if (!dismissed) return true;
  if (dismissed.completed) return false;
  return Date.now() - dismissed.at >= SNOOZE_MS;
};

export const markWelcomeOfferSeen = (): void => {
  try { sessionStorage.setItem(SESSION_KEY, VERSION); } catch { /* ignore */ }
};

export const snoozeWelcomeOffer = (): void => {
  try {
    localStorage.setItem(DISMISSED_KEY, JSON.stringify({ version: VERSION, at: Date.now() }));
    sessionStorage.setItem(NUDGE_KEY, VERSION);
  } catch {
    /* ignore */
  }
};

/** After dismiss, keep a compact reopen chip until they claim or leave. */
export const welcomeOfferNudgeMayShow = (): boolean => {
  try {
    if (sessionStorage.getItem(NUDGE_KEY) !== VERSION) return false;
  } catch {
    return false;
  }
  const dismissed = readDismissal();
  return Boolean(dismissed) && !dismissed?.completed;
};

export const clearWelcomeOfferNudge = (): void => {
  try { sessionStorage.removeItem(NUDGE_KEY); } catch { /* ignore */ }
};

export const completeWelcomeOffer = (): void => {
  try {
    localStorage.setItem(
      DISMISSED_KEY,
      JSON.stringify({ version: VERSION, at: Date.now(), completed: true }),
    );
    sessionStorage.setItem(SESSION_KEY, VERSION);
    sessionStorage.removeItem(NUDGE_KEY);
  } catch {
    /* ignore */
  }
};
