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
