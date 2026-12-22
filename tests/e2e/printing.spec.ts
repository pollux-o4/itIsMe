import { bring } from './layout/deck';
import { expect, test } from '@playwright/test';

declare global {
  interface Window { printSnapshots: { ready: boolean; originals: boolean }[] }
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.printSnapshots = [];
    window.print = () => {
      window.dispatchEvent(new Event('beforeprint'));
      const pictures = [...document.querySelectorAll<HTMLImageElement>('img[data-print-src]')];
      window.printSnapshots.push({
        ready: pictures.length > 0 && pictures.every(el => el.complete && el.naturalWidth > 0),
        originals: pictures.every(el => el.src.endsWith(el.dataset.printSrc!) && !el.hasAttribute('srcset')),
      });
      window.dispatchEvent(new Event('afterprint'));
    };
  });
});

// How printing fails, waits and recovers is one piece of logic (scripts/story/printing.ts), so one browser settles it;
// that every engine prepares and restores the pictures is in story.spec.ts.
test('failed print images report an actionable error and allow retry', async ({ page }) => {
  await page.goto('./');
  const originalURL = new URL((await page.locator('.evidence-picture img').first().getAttribute('data-print-src'))!, page.url()).href;
  await page.route(originalURL, route => route.abort());
  await bring(page.locator('[data-print]'));
  await page.getByRole('button', { name: 'PDF로 저장' }).click();
  await expect(page.locator('[data-print-status]')).toContainText('다시 시도');
  await expect(page.getByRole('button', { name: 'PDF로 저장' })).toBeEnabled();
  expect(await page.evaluate(() => window.printSnapshots)).toEqual([]);
  await page.unroute(originalURL);
  await page.getByRole('button', { name: 'PDF로 저장' }).click();
  await expect.poll(() => page.evaluate(() => window.printSnapshots)).toEqual([{ ready: true, originals: true }]);
});

test('print timeout and page departure cancel pending preparation', async ({ page }) => {
  await page.clock.install();
  await page.goto('./');
  await bring(page.locator('[data-print]'));
  const originalURL = new URL((await page.locator('.evidence-picture img').first().getAttribute('data-print-src'))!, page.url()).href;
  await page.route(originalURL, () => {});
  await page.getByRole('button', { name: 'PDF로 저장' }).click();
  await expect(page.getByRole('button', { name: '인쇄 준비 중' })).toBeDisabled();
  await page.clock.runFor(11000);
  await expect(page.locator('[data-print-status]')).toContainText('다시 시도');
  await page.getByRole('button', { name: 'PDF로 저장' }).click();
  await page.goto('./notes/');
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.goBack();
  await bring(page.locator('[data-print]'));
  await expect(page.getByRole('button', { name: 'PDF로 저장' })).toBeEnabled();
  expect(await page.evaluate(() => window.printSnapshots)).toEqual([]);
});

test('a nonblocking print dialog keeps the print state until afterprint', async ({ page }) => {
  await page.goto('./');
  await bring(page.locator('[data-print]'));
  await page.evaluate(() => { window.print = () => window.dispatchEvent(new Event('beforeprint')); });
  await page.getByRole('button', { name: 'PDF로 저장' }).click();
  await expect(page.getByRole('button', { name: 'PDF로 저장' })).toBeEnabled();
  await expect(page.locator('.hero-portrait img')).not.toHaveAttribute('srcset');
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(page.locator('[data-disclosure][open]')).toHaveCount(0);
  await expect(page.locator('.hero-portrait img')).toHaveAttribute('srcset');
});

test('a rejected native print call restores the page for retry', async ({ page }) => {
  await page.goto('./');
  await bring(page.locator('[data-print]'));
  await page.evaluate(() => { window.print = () => { throw new Error('Printing unavailable'); }; });
  await page.getByRole('button', { name: 'PDF로 저장' }).click();
  await expect(page.locator('[data-print-status]')).toContainText('다시 시도');
  await expect(page.getByRole('button', { name: 'PDF로 저장' })).toBeEnabled();
  await expect(page.locator('[data-disclosure][open]')).toHaveCount(0);
  await expect(page.locator('.hero-portrait img')).toHaveAttribute('srcset');
});

test('Chromium renders a complete print artifact and restores the screen', async ({ page }, testInfo) => {
  await page.goto('./');
  await bring(page.locator('[data-print]'));
  await page.evaluate(() => { window.print = () => window.dispatchEvent(new Event('beforeprint')); });
  await page.getByRole('button', { name: 'PDF로 저장' }).click();
  await expect(page.getByRole('button', { name: 'PDF로 저장' })).toBeEnabled();
  const output = await page.pdf({ path: testInfo.outputPath('portfolio.pdf'), preferCSSPageSize: true, printBackground: true });
  expect(output.length).toBeGreaterThan(100000);
  // One 1600x900 page per sheet (ADR-0002): the page count equals the sheet count and aspect ratio is 16:9.
  const pdf = output.toString('latin1');
  const pages = (pdf.match(/\/Type\s*\/Page\b/g) ?? []).length;
  expect(pages).toBe(await page.locator('.slide').count());
  const [, width, height] = pdf.match(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/)!;
  expect(Number(width) / Number(height)).toBeCloseTo(16 / 9, 2);
  await expect(page.locator('[data-disclosure][open]')).toHaveCount(0);
  await expect(page.locator('.hero-portrait img')).toHaveAttribute('srcset');
});
