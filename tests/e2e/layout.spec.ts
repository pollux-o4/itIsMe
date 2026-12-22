import { expect, test } from '@playwright/test';
import { auditLayout } from './layout/audit';
import { settleStory } from './layout/settle';

// Runs once per Playwright project, so every configured viewport and engine holds the same invariants.
test('layout invariants hold at this viewport', async ({ page }) => {
  await settleStory(page);
  const violations = await page.evaluate(auditLayout);
  expect(violations.map(v => `[${v.rule}] ${v.where}: ${v.detail}`)).toEqual([]);
});
