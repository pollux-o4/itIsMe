import { expect, test } from '@playwright/test';
import { THEME } from '../../src/lib/preferences';

// SPEC 4.1: the settings menu offers system, light and dark; the choice is applied before paint on the next visit.

// The paper: on stage, the sheet shown (the page behind it is the desk); in flow, the page itself.
const paper = (page: import('@playwright/test').Page) =>
  page.evaluate(() => getComputedStyle(document.querySelector('html[data-stage] .slide[data-deck] .shell') ?? document.querySelector('.story-body')!).backgroundColor);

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
  await page.waitForSelector('.story-body', { state: 'attached' }); // on stage the body holds only fixed sheets, so it has no box
  await expect(page.locator('html')).toHaveAttribute(THEME.attribute, 'light');

  await page.locator('.view-trigger').click();
  await page.locator('.view-panel [data-choices="theme"] [data-choice="system"]').click();
  await expect(page.locator('html')).toHaveAttribute(THEME.attribute, 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute(THEME.attribute, 'light');
});

// DECK-004: the masthead and the strip round the sheet are one desk, and the desk follows the theme.
test('the masthead lies on the same desk as the sheet, in either theme', async ({ page }) => {
  await page.setViewportSize({ width: 1551, height: 886 });
  const desks = new Set<string>();
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await page.goto('./');
    await expect(page.locator('html')).toHaveAttribute(THEME.attribute, colorScheme);
    await expect(page.locator('.slide[data-deck]')).toHaveCount(1);
    const desk = await page.evaluate(() => getComputedStyle(document.querySelector('.story-body')!).backgroundColor);
    await expect(page.locator('.masthead')).toHaveCSS('background-color', desk);
    expect(await paper(page)).not.toBe(desk);
    desks.add(desk);
  }
  expect(desks.size).toBe(2);
});
