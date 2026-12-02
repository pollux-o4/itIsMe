import { expect, test } from '@playwright/test';

// SPEC 4.1: full screen is remembered; after a reload it returns on the reader's first click, and Esc-style exits forget it.
test('full screen comes back on the first click after a reload', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-1440', 'One desktop browser with the fullscreen API.');
  await page.goto('./');
  const on = () => page.evaluate(() => Boolean(document.fullscreenElement));
  await page.locator('.view-trigger').click();
  await page.locator('[data-fullscreen-toggle]').click();
  await expect.poll(on).toBe(true);

  await page.reload();
  expect(await on()).toBe(false);
  await page.mouse.click(5, 400);
  await expect.poll(on).toBe(true);

  await page.evaluate(() => document.exitFullscreen());
  await expect.poll(on).toBe(false);
  await page.reload();
  await page.mouse.click(5, 400);
  await page.waitForTimeout(300);
  expect(await on()).toBe(false);
});

// SPEC 4.1: the first visit asks once, sheets (with full screen) or scrolling; a choice or a close never asks again.
test('the first-visit bar chooses the view once', async ({ page }, testInfo) => {
  test.skip(!['chromium-1440', 'chromium-390'].includes(testInfo.project.name), 'One wide and one narrow screen.');
  const isSheet = () => page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType.startsWith('y'));
  await page.goto('./');
  await page.locator('.view-offer-sheet').click();
  await expect.poll(isSheet).toBe(true);
  await expect(page.locator('.view-offer')).toHaveCount(0);
  await page.evaluate(() => document.fullscreenElement && document.exitFullscreen());
  await page.reload();
  await page.waitForTimeout(2400);
  await expect(page.locator('.view-offer')).toHaveCount(0);

  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('.view-offer-flow').click();
  await expect.poll(isSheet).toBe(false);
  await page.locator('.view-trigger').click();
  await expect(page.locator('[data-choices="view"] [data-choice="flow"]')).toHaveAttribute('aria-pressed', 'true');
});

test('the first-visit bar closes by itself after three seconds', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-1440', 'Timing needs one project.');
  await page.goto('./');
  await expect(page.locator('.view-offer')).toBeVisible();
  await expect(page.locator('.view-offer')).toHaveCount(0, { timeout: 5000 });
  await page.reload();
  await page.waitForTimeout(2400);
  await expect(page.locator('.view-offer')).toHaveCount(0);
});
