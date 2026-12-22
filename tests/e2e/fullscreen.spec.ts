import { expect, test } from '@playwright/test';
import { isSheetView } from './layout/sheet-view';

// SPEC 4.1: full screen is remembered; after a reload it returns on the reader's first click, and Esc-style exits forget it.
test('full screen comes back on the first click after a reload', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-1440', 'One desktop browser with the fullscreen API.');
  await page.clock.install();
  await page.goto('./');
  const on = () => page.evaluate(() => Boolean(document.fullscreenElement));
  // The choice is written on fullscreenchange, a frame after the element changes; a reload in between would lose it.
  const remembered = () => page.evaluate(() => [Boolean(document.fullscreenElement), localStorage.getItem('itisme:fullscreen') === '1']);
  await page.locator('.view-trigger').click();
  await page.locator('[data-fullscreen-toggle]').click();
  await expect.poll(remembered).toEqual([true, true]);

  await page.reload();
  expect(await on()).toBe(false);
  await page.mouse.click(5, 400);
  await expect.poll(remembered).toEqual([true, true]);

  await page.evaluate(() => document.exitFullscreen());
  await expect.poll(remembered).toEqual([false, false]);
  await page.reload();
  await page.mouse.click(5, 400);
  await page.clock.runFor(300);
  expect(await on()).toBe(false);
});

// SPEC 4.1: every load offers the view at once, closes by itself after three seconds and points to the settings button.
test('the view bar appears on every load, closes by itself and points to the settings', async ({ page }, testInfo) => {
  await page.clock.install();
  if (testInfo.project.name === 'chromium-390') {
    // A portrait screen always scrolls, so there is nothing to offer.
    await page.goto('./');
    await page.clock.runFor(500);
    await expect(page.locator('.view-offer')).toBeHidden();
    return;
  }
  const isSheet = () => isSheetView(page);
  await page.goto('./');
  await expect(page.locator('.view-offer')).toBeVisible({ timeout: 1000 });
  await page.clock.runFor(3500);
  await expect(page.locator('.view-offer')).toBeHidden();
  await expect(page.locator('.view-trigger.is-pointed')).toHaveCount(1);

  await page.reload();
  await page.locator('.view-offer').hover();
  await page.clock.runFor(3500);
  await expect(page.locator('.view-offer')).toBeVisible();
  await page.locator('.view-offer-sheet').click();
  await expect.poll(isSheet).toBe(true);
  await page.evaluate(() => document.fullscreenElement && document.exitFullscreen());

  await page.reload();
  await page.locator('.view-offer-flow').click();
  await expect.poll(isSheet).toBe(false);
  await page.locator('.view-trigger').click();
  await expect(page.locator('.view-panel [data-choices="view"] [data-choice="flow"]')).toHaveAttribute('aria-pressed', 'true');
});
