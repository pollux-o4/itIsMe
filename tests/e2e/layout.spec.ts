import { expect, test } from '@playwright/test';
import { auditLayout } from './layout/audit';
import { settleStory } from './layout/settle';

// Runs once per Playwright project, so every configured viewport and engine holds the same invariants.
test('layout invariants hold at this viewport', async ({ page }) => {
  await settleStory(page);
  const violations = await page.evaluate(auditLayout);
  expect(violations.map(v => `[${v.rule}] ${v.where}: ${v.detail}`)).toEqual([]);
});

// SPEC 4.6: every project, course and job is named whole, wherever it stands in the year.
test('no timeline label is cut short', async ({ page }) => {
  await page.goto('./');
  const cut = await page.locator('.bar-name, .tile-name').evaluateAll(names => names
    // A tile's name may lean into the 8px gap beside it (nothing clips it there), never into the next name.
    .filter(name => name.scrollWidth > name.clientWidth + (name.matches('.tile-name') ? 7 : 1) || name.scrollHeight > name.clientHeight + 1).map(name => name.textContent));
  expect(cut).toEqual([]);
  // Names may differ in length; the pictures nearest the axis still stand in one row.
  const rows = await page.locator('.track-half').evaluateAll(tracks => tracks.map(track =>
    new Set([...track.querySelectorAll('ul > li:first-child .tile-media')].map(media => Math.round(media.getBoundingClientRect().top))).size));
  expect(Math.max(...rows)).toBe(1);
  // At the year's end a label has no room to its right, so it ends with its bar.
  const past = await page.locator('.is-late:not([aria-hidden])').evaluateAll(bars => bars.map(bar =>
    Math.abs(bar.querySelector('.bar-label')!.getBoundingClientRect().right - bar.querySelector('.bar-span')!.getBoundingClientRect().right)));
  expect(past.length).toBeGreaterThan(0);
  expect(Math.max(...past)).toBeLessThanOrEqual(1);
});
