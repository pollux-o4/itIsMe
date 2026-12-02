import { expect, test } from '@playwright/test';
import { THEME } from '../../src/lib/preferences';

// SPEC 4.1: the settings menu offers system, light and dark; the choice is applied before paint on the next visit.
test.beforeEach(({}, testInfo) => test.skip(!['chromium-1440', 'chromium-390'].includes(testInfo.project.name), 'One wide and one narrow screen.'));

const paper = (page: import('@playwright/test').Page) =>
  page.evaluate(() => getComputedStyle(document.querySelector('.story-body')!).backgroundColor);

test('the theme follows the system until the reader chooses, and the choice persists', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute(THEME.attribute, 'dark');
  const darkPaper = await paper(page);

  await page.locator('.view-trigger').click();
  await expect(page.locator('.view-panel [data-choices="theme"] [data-choice="system"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.view-panel [data-choices="theme"] [data-choice="light"]').click();
  await expect(page.locator('html')).toHaveAttribute(THEME.attribute, 'light');
  expect(await paper(page)).not.toBe(darkPaper);

  // Restored before first paint: the attribute is already there when the document is parsed.
  await page.reload({ waitUntil: 'commit' });
  await page.waitForSelector('.story-body');
  await expect(page.locator('html')).toHaveAttribute(THEME.attribute, 'light');

  await page.locator('.view-trigger').click();
  await page.locator('.view-panel [data-choices="theme"] [data-choice="system"]').click();
  await expect(page.locator('html')).toHaveAttribute(THEME.attribute, 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute(THEME.attribute, 'light');
});
