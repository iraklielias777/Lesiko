import { expect, test } from '@playwright/test';
import { useEnglish, waitForStorefront } from './helpers';

const salesStub = `
  (() => {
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
      if (!trigger) return;
      event.preventDefault();
      window.__salesOpened = {
        language: trigger.getAttribute('data-language'),
        href: trigger.getAttribute('href')
      };
      window.dispatchEvent(new CustomEvent('whisperr-sales:open', {
        detail: { product: null }
      }));
    });
    activate();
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
});

test('hero adviser CTA becomes ready and opens Recall Sales in English', async ({ page }) => {
  await page.goto('/');
  await waitForStorefront(page);

  const trigger = page.getByRole('link', { name: 'Talk to a beauty adviser' });
  await expect(trigger).toBeVisible();
  await expect(trigger).toHaveAttribute('href', '/help');
  await expect(trigger).toHaveAttribute('data-language', 'en-US');
  await expect(trigger).toHaveClass(/whisperr-ready/);
  await expect(trigger).toContainText('Powered by');
  await expect(trigger).toContainText('Whisperr');
  const avatar = trigger.locator('img');
  await expect(avatar).toHaveAttribute('src', '/lesiko-ai-beauty-adviser.webp');
  await expect.poll(() => avatar.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);

  await trigger.click();
  await expect.poll(() => page.evaluate(() =>
    (window as typeof window & {
      __salesOpened?: { language: string; href: string };
    }).__salesOpened,
  )).toEqual({ language: 'en-US', href: '/help' });
  expect(new URL(page.url()).pathname).toBe('/');
});

test('hero adviser CTA carries Georgian call language', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'ka'));
  await page.goto('/?lang=ka');
  await waitForStorefront(page);

  const trigger = page.getByRole('link', { name: 'ესაუბრეთ სილამაზის კონსულტანტს' });
  await expect(trigger).toBeVisible();
  await expect(trigger).toHaveAttribute('data-language', 'ka-GE');
});
