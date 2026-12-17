import { expect, test } from '@playwright/test';
import { waitForStorefront } from './helpers';

const openOffer = async (page: import('@playwright/test').Page) => {
  await page.waitForTimeout(1_600);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible({ timeout: 5_000 });
  return dialog;
};

const fillOfferForm = async (
  dialog: import('@playwright/test').Locator,
  values: { name: string; email: string; phone?: string; password: string },
) => {
  await dialog.getByLabel('First Name').fill(values.name);
  await dialog.getByLabel('Email Address').fill(values.email);
  await dialog.getByLabel('Phone').fill(values.phone ?? '+995555000111');
  await dialog.getByLabel('Password').fill(values.password);
  await dialog.getByRole('checkbox', { name: /agree to LesiKo offers by email and SMS/i }).check();
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('i18nextLng', 'en');
    localStorage.setItem('lesiko-lang-chosen', '1');
    localStorage.removeItem('lesiko-welcome-offer-dismissed');
    sessionStorage.removeItem('lesiko-welcome-offer-seen');
  });
  await page.route('https://whisperr-recall.vercel.app/widget.js', route => route.fulfill({
    status: 200,
    contentType: 'application/javascript',
    body: `
      (() => {
        const handlers = {};
        window.__recallCloseCount = 0;
        window.Recall = {
          on(event, fn) { (handlers[event] ||= []).push(fn); },
          open() { (handlers.opened || []).forEach(fn => fn()); },
          close() {
            window.__recallCloseCount += 1;
            (handlers.closed || []).forEach(fn => fn());
          }
        };
        const frame = document.createElement('iframe');
        frame.src = 'https://whisperr-recall.vercel.app/widget-frame-test';
        frame.dataset.testRecallFrame = 'true';
        document.body.appendChild(frame);
      })();
    `,
  }));
  await page.route('https://whisperr-recall.vercel.app/widget-frame-test', route => route.fulfill({
    status: 200,
    contentType: 'text/html',
    body: '<!doctype html><title>Recall test frame</title>',
  }));
});

test('welcome offer is accessible, responsive, and snoozes after dismissal', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await waitForStorefront(page);

  const dialog = await openOffer(page);
  expect(await dialog.evaluate(element => element.scrollTop)).toBe(0);
  await expect(dialog.getByRole('heading', { name: /10% off your first order/i })).toBeVisible();
  await expect(dialog.getByLabel('First Name')).toBeVisible();
  await expect(dialog.getByLabel('Email Address')).toBeVisible();
  await expect(dialog.getByLabel('Phone')).toBeVisible();
  await expect(dialog.getByLabel('Password')).toBeVisible();
  const submit = dialog.getByRole('button', { name: /Unlock 10%/i });
  await expect(submit).toBeVisible();
  await expect(page.locator('body')).toHaveClass(/lesiko-welcome-offer-open/);
  await expect(page.locator('iframe[data-test-recall-frame]')).toHaveCSS('visibility', 'hidden');
  const dialogBox = await dialog.boundingBox();
  expect(dialogBox).not.toBeNull();
  expect(dialogBox!.y + dialogBox!.height).toBeLessThanOrEqual(844);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await dialog.getByLabel('First Name').fill('Nino');
  await dialog.getByLabel('Email Address').fill('nino@example.com');
  await dialog.getByLabel('Phone').fill('+995555000111');
  const password = dialog.getByLabel('Password');
  await password.fill('short');
  await submit.click();
  await expect(password).toHaveAttribute('minlength', '8');
  await expect(dialog).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => page.evaluate(() =>
    Boolean(localStorage.getItem('lesiko-welcome-offer-dismissed')),
  )).toBe(true);
});

test('desktop offer fits the viewport and keeps the CTA reachable', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 760 });
  await page.goto('/');
  await waitForStorefront(page);

  const dialog = await openOffer(page);
  const dialogBox = await dialog.boundingBox();
  expect(dialogBox).not.toBeNull();
  expect(dialogBox!.height).toBeLessThanOrEqual(760);
  await expect(dialog.getByRole('button', { name: /Unlock 10%/i })).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Sign In' })).toBeVisible();
});

test('chat and welcome offer yield to each other instead of stacking', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await waitForStorefront(page);

  const dialog = await openOffer(page);
  await expect.poll(() => page.evaluate(() =>
    (window as typeof window & { __recallCloseCount?: number }).__recallCloseCount,
  )).toBeGreaterThan(0);

  await page.evaluate(() => window.Recall?.open?.());
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('body')).not.toHaveClass(/lesiko-welcome-offer-open/);
  await expect(page.locator('iframe[data-test-recall-frame]')).not.toHaveCSS('visibility', 'hidden');
});

test('active sales adviser defers the welcome offer', async ({ page }) => {
  await page.goto('/');
  await waitForStorefront(page);
  await page.evaluate(() => window.dispatchEvent(new Event('whisperr-sales:open')));
  await page.waitForTimeout(1_600);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(500);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('welcome offer is excluded from account-entry routes', async ({ page }) => {
  await page.goto('/login');
  await waitForStorefront(page);
  await page.waitForTimeout(1_600);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(500);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('welcome offer renders in Georgian', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'ka'));
  await page.goto('/?lang=ka');
  await waitForStorefront(page);
  const dialog = await openOffer(page);
  await expect(dialog.getByRole('heading', {
    name: /10% პირველ შეკვეთაზე/,
  })).toBeVisible();
});

test('inline registration requires both marketing consents', async ({ page }) => {
  await page.goto('/');
  await waitForStorefront(page);
  const dialog = await openOffer(page);
  await dialog.getByLabel('First Name').fill('Nino');
  await dialog.getByLabel('Email Address').fill('nino@example.com');
  await dialog.getByLabel('Phone').fill('+995555000111');
  await dialog.getByLabel('Password').fill('safe-password');
  await dialog.getByRole('button', { name: /Unlock 10%/i }).click();
  await expect(dialog.getByRole('alert')).toContainText(/Tick the box to accept offers by email and SMS/i);
  await expect(dialog).toBeVisible();
});

test('inline registration shows the email-confirmation state', async ({ page }) => {
  const now = new Date().toISOString();
  await page.route('**/auth/v1/signup**', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      id: '10000000-0000-4000-8000-000000000001',
      aud: 'authenticated',
      role: 'authenticated',
      email: 'nino@example.com',
      confirmation_sent_at: now,
      app_metadata: { provider: 'email', providers: ['email'] },
      user_metadata: { firstName: 'Nino' },
      identities: [],
      created_at: now,
      updated_at: now,
    }),
  }));
  await page.route('**/rest/v1/profiles**', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(null),
  }));

  await page.goto('/');
  await waitForStorefront(page);
  const dialog = await openOffer(page);
  await fillOfferForm(dialog, {
    name: 'Nino',
    email: 'nino@example.com',
    password: 'safe-password',
  });
  await dialog.getByRole('button', { name: /Unlock 10%/i }).click();
  await expect(dialog.getByRole('heading', { name: 'Confirm your email' })).toBeVisible();
  await expect(dialog).toContainText('nino@example.com');
});

test('inline registration exposes provider errors without closing', async ({ page }) => {
  await page.route('**/auth/v1/signup**', route => route.fulfill({
    status: 422,
    contentType: 'application/json',
    body: JSON.stringify({
      code: 'user_already_exists',
      msg: 'An account with this email already exists',
    }),
  }));

  await page.goto('/');
  await waitForStorefront(page);
  const dialog = await openOffer(page);
  await fillOfferForm(dialog, {
    name: 'Nino',
    email: 'existing@example.com',
    password: 'safe-password',
  });
  await dialog.getByRole('button', { name: /Unlock 10%/i }).click();
  await expect(dialog.getByRole('alert')).toContainText(/already exists/i);
  await expect(dialog).toBeVisible();
});

test('inline registration keeps the signed-in success state visible', async ({ page }) => {
  const userId = '10000000-0000-4000-8000-000000000002';
  const email = 'mari@example.com';
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const accessToken = `${encode({ alg: 'none', typ: 'JWT' })}.${encode({
    sub: userId,
    email,
    role: 'authenticated',
    aud: 'authenticated',
    exp: expiresAt,
  })}.signature`;
  const user = {
    id: userId,
    aud: 'authenticated',
    role: 'authenticated',
    email,
    email_confirmed_at: new Date().toISOString(),
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: { firstName: 'Mari' },
    identities: [],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  await page.route('**/auth/v1/signup**', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      access_token: accessToken,
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: expiresAt,
      refresh_token: 'refresh-token',
      user,
    }),
  }));
  await page.route('**/rest/v1/profiles**', route => route.fulfill({
    status: 200,
    contentType: 'application/vnd.pgrst.object+json',
    body: JSON.stringify({
      id: userId,
      email,
      first_name: 'Mari',
      last_name: '',
      phone: '+995555000111',
      role: 'customer',
      created_at: user.created_at,
    }),
  }));

  await page.goto('/');
  await waitForStorefront(page);
  const dialog = await openOffer(page);
  await fillOfferForm(dialog, {
    name: 'Mari',
    email,
    password: 'safe-password',
  });
  await dialog.getByRole('button', { name: /Unlock 10%/i }).click();
  await expect(dialog.getByRole('heading', { name: 'Your 10% is ready.' })).toBeVisible();
  await dialog.getByRole('button', { name: /Start shopping/i }).click();
  await expect(dialog).toHaveCount(0);
});
