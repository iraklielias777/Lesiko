import { expect, test } from '@playwright/test';
import {
  addInStockProduct,
  fillLabeled,
  fillShipping,
  GUEST,
  goToCheckout,
  stubPaymentStack,
  useEnglish,
  waitForStorefront,
} from './helpers';

test.beforeEach(async ({ page }) => {
  await useEnglish(page);
});

test('product page adds to bag and opens checkout', async ({ page }) => {
  await addInStockProduct(page);
  await page.getByRole('link', { name: /Checkout|Request this order/ }).click();
  await expect(page.getByRole('heading', { name: /Contact/ })).toBeVisible();
});

test('Georgia checkout uses flat shipping and opens payment', async ({ page }) => {
  const captured: { quotes?: unknown[]; tokens?: unknown[] } = { quotes: [], tokens: [] };
  await stubPaymentStack(page, captured);
  await goToCheckout(page);
  await fillShipping(page);

  await expect(page.getByText(/Delivery in Georgia/i)).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(0);

  await page.getByRole('button', { name: /Continue to Payment/ }).click();
  await expect(page.getByRole('heading', { name: 'Payment Method' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/arrange the courier after payment|arrange dispatch after payment/i)).toBeVisible();
  await expect(page.locator('#flitt-checkout')).toBeVisible();
  await expect.poll(() => (captured.tokens?.length ?? 0) + (captured.quotes?.length ?? 0)).toBeGreaterThan(0);

  const snapshot = captured.quotes
    ?.map((raw) => (raw as { p_order?: { shippingQuote?: { source?: string; fee?: number }; shippingAddress?: { country?: string } } })
      ?.p_order)
    .find(Boolean);
  expect(snapshot?.shippingQuote?.source).toBe('fallback');
  expect(snapshot?.shippingAddress?.country).toBe('GE');
});

test('abroad checkout charges international flat fee', async ({ page }) => {
  const captured: { quotes?: unknown[] } = { quotes: [] };
  await stubPaymentStack(page, captured);
  await goToCheckout(page);
  await fillShipping(page, { country: 'DE' });

  await expect(page.getByText(/International delivery/i)).toBeVisible();
  await page.getByRole('button', { name: /Continue to Payment/ }).click();
  await expect(page.getByRole('heading', { name: 'Payment Method' })).toBeVisible({ timeout: 20_000 });

  await expect.poll(() => captured.quotes?.length ?? 0).toBeGreaterThan(0);
  const snapshot = captured.quotes
    ?.map((raw) => (raw as {
      p_order?: {
        shippingQuote?: { source?: string; fee?: number };
        shippingAddress?: { country?: string };
      };
    })?.p_order)
    .find(Boolean);

  expect(snapshot?.shippingAddress?.country).toBe('DE');
  expect(snapshot?.shippingQuote?.source).toBe('fallback');
  expect(snapshot?.shippingQuote?.fee).toBe(25);
});

test('track-order shows courier name and tracking link', async ({ page }) => {
  await stubPaymentStack(page);
  await page.goto('/track-order');
  await waitForStorefront(page);
  await fillLabeled(page, 'Order number', 'LKPLAYWR');
  await page.locator('input[type="email"]').fill(GUEST.email);
  await page.getByRole('button', { name: 'Find order' }).click();
  await expect(page.getByText('Tb Delivery')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Track shipment' })).toHaveAttribute(
    'href',
    'https://example.com/track/LKPLAYWR',
  );
});
