import { expect, test } from '@playwright/test';
import { useEnglish, waitForStorefront } from './helpers';

const salesStub = `
  (() => {
    let open = false;
    const activate = () => {
      document.querySelectorAll('[data-whisperr-sales]').forEach(
        element => element.classList.add('whisperr-ready')
      );
    };
    new MutationObserver(activate).observe(document.documentElement, {
      childList: true,
      subtree: true
    });
    document.addEventListener('click', event => {
      const trigger = event.target.closest('[data-whisperr-sales]');
      if (!trigger || !window.WhisperrSales.ready) return;
      event.preventDefault();
      open = true;
      window.__salesOpened = {
        language: trigger.getAttribute('data-language'),
        href: trigger.getAttribute('href')
      };
      window.dispatchEvent(new CustomEvent('whisperr-sales:open', {
        detail: { product: null }
      }));
    });
    activate();
    window.WhisperrSales = {
      ready: true,
      close() {
        if (!open) return;
        open = false;
        window.dispatchEvent(new Event('whisperr-sales:close'));
      }
    };
    window.dispatchEvent(new Event('whisperr-sales:ready'));
  })();
`;

test.beforeEach(async ({ page }) => {
  await useEnglish(page);
  await page.route('https://whisperr-recall.vercel.app/sales.js', route => route.fulfill({
    status: 200,
    contentType: 'application/javascript',
    body: salesStub,
  }));
  await page.route('https://whisperr-recall.vercel.app/widget.js', route => route.fulfill({
    status: 200,
    contentType: 'application/javascript',
    body: `
      window.__recallCloseCount = 0;
      window.__recallOpenCount = 0;
      window.Recall = {
        on() {},
        open() { window.__recallOpenCount += 1; },
        close() { window.__recallCloseCount += 1; }
      };
    `,
  }));
});

test('hero adviser CTA becomes ready and opens Recall Sales in English', async ({ page }) => {
  await page.goto('/');
  await waitForStorefront(page);

  const trigger = page.getByRole('link', { name: 'Talk to a beauty adviser' });
  await expect(trigger).toBeVisible();
  await expect(trigger).toHaveAttribute('href', '/help');
  await expect(trigger).toHaveAttribute('data-language', 'en-US');
  await expect(trigger).toHaveClass(/whisperr-ready/);
  await expect(page.locator('[data-whisperr-sales]:visible')).toHaveCount(1);
  await expect(page.locator('span[data-whisperr-sales][hidden]')).toHaveCount(0);
  await expect(page.locator(
    'script[data-recall-widget="wk_live_h3gcpQhCmsAQTjQ3tJQeoxAk"]',
  )).toHaveCount(1);
  await expect(trigger).toContainText('Powered by');
  await expect(trigger).toContainText('Whisperr');
  await expect(trigger.locator('[data-adviser-status]')).toHaveCount(1);
  const avatar = trigger.locator('img');
  await expect(avatar).toHaveAttribute('src', '/lesiko-ai-beauty-adviser.webp');
  await expect.poll(() => avatar.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);

  await trigger.click();
  await expect.poll(() => page.evaluate(() =>
    (window as typeof window & {
      __salesOpened?: { language: string; href: string };
    }).__salesOpened,
  )).toEqual({ language: 'en-US', href: '/help' });
  await expect.poll(() => page.evaluate(() =>
    (window as typeof window & { __recallCloseCount?: number }).__recallCloseCount,
  )).toBeGreaterThan(0);
  expect(new URL(page.url()).pathname).toBe('/');
});

test('hero adviser CTA carries Georgian call language', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'ka'));
  await page.goto('/?lang=ka');
  await waitForStorefront(page);

  const trigger = page.getByRole('link', { name: 'ესაუბრეთ კონსულტანტს' });
  await expect(trigger).toBeVisible();
  await expect(trigger).toHaveAttribute('data-language', 'ka-GE');

  const title = trigger.locator('[data-adviser-title]');
  const hint = trigger.locator('[data-adviser-hint]');
  const lineCount = (locator: ReturnType<typeof trigger.locator>) => locator.evaluate(node => {
    const range = document.createRange();
    range.selectNodeContents(node);
    return [...range.getClientRects()].filter(rect => rect.width > 0).length;
  });

  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(title).toHaveCSS('white-space', 'nowrap');
    await expect(hint).toHaveCSS('white-space', 'nowrap');
    await expect.poll(() => lineCount(title)).toBe(1);
    await expect.poll(() => lineCount(hint)).toBe(1);
    await expect(trigger.locator('[data-adviser-status]')).toHaveCount(1);
    await expect(trigger.locator('[data-adviser-hint] [class*="rounded-full"]')).toHaveCount(0);
    await expect.poll(() => title.evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
    await expect.poll(async () => trigger.evaluate(node => Math.round(node.getBoundingClientRect().height))).toBe(72);
  }
});

test('sales widget is not loaded away from the homepage', async ({ page }) => {
  await page.goto('/help');
  await waitForStorefront(page);

  await expect(page.locator('[data-whisperr-sales]:visible')).toHaveCount(0);
  await expect(page.locator(
    'script[data-recall-widget="wk_live_h3gcpQhCmsAQTjQ3tJQeoxAk"]',
  )).toHaveCount(0);
});

test('hero adviser falls back to the working chat while Sales is unavailable', async ({ page }) => {
  await page.goto('/');
  await waitForStorefront(page);
  await page.evaluate(() => {
    if (window.WhisperrSales) window.WhisperrSales.ready = false;
  });

  await page.getByRole('link', { name: 'Talk to a beauty adviser' }).click();
  await expect.poll(() => page.evaluate(() =>
    (window as typeof window & { __recallOpenCount?: number }).__recallOpenCount,
  )).toBe(1);
  expect(new URL(page.url()).pathname).toBe('/');
});
