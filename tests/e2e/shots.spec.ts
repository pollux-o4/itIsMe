import { test } from '@playwright/test';
import { settleStory } from './layout/settle';

// Review screenshots per chapter for every configured viewport: `pnpm shots` → output/shots/<project>/.
test.skip(!process.env.SHOTS, 'screenshots only on request (pnpm shots)');

test('capture every chapter', async ({ page }, info) => {
  await settleStory(page);
  const ids = await page.locator('main > section[id], footer[id]').evaluateAll(els => els.map(el => el.id));
  for (const [i, id] of ids.entries()) {
    await page.locator(`#${id}`).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `output/shots/${info.project.name}/${String(i).padStart(2, '0')}-${id}.png` });
  }
});
