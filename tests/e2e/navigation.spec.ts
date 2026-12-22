import { expect, test } from '@playwright/test';
import { MEDIA } from '../../src/lib/sheet';

test.use({ reducedMotion: 'no-preference' });

declare global { interface Window { scrollSamples: number[] } }

// Landscape sheets sit under a masthead that stays (ADR-0002); hiding is for flow reading.
const sheets = (page: import('@playwright/test').Page) => page.evaluate(query => matchMedia(query).matches, MEDIA.sheet);

test('masthead hides on downward reading and returns upward or for keyboard focus', async ({ page }) => {
  await page.goto('./');
  test.skip(await sheets(page), 'The masthead stays over sheets.');
  const masthead = page.locator('.masthead');
  await expect(page.locator('.reading-progress span')).toHaveAttribute('style', /scaleX/);
  await page.evaluate(() => window.scrollTo({ top: 400, behavior: 'instant' }));
  await expect(masthead).toHaveClass(/is-scroll-hidden/);
  await page.evaluate(() => window.scrollTo({ top: 300, behavior: 'instant' }));
  await expect(masthead).not.toHaveClass(/is-scroll-hidden/);
  await page.getByRole('link', { name: '03 엔진 수명' }).focus();
  await page.evaluate(() => window.scrollTo({ top: 950, behavior: 'instant' }));
  await expect(masthead).not.toHaveClass(/is-scroll-hidden/);
});

test('anchor motion is gradual and still reaches its target when resized mid-scroll', async ({ page }) => {
  await page.goto('./');
  test.skip(await sheets(page), 'Sheets are a deck: a contents jump lands at once (next test).');
  await page.evaluate(() => {
    window.scrollSamples = [];
    document.querySelector<HTMLAnchorElement>('.story-nav a[href="#engine"]')!.addEventListener('click', () => {
      function sample() {
        window.scrollSamples.push(scrollY);
        if (window.scrollSamples.length < 4) requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    }, { once: true });
  });
  await page.getByRole('link', { name: '03 엔진 수명' }).press('Enter');
  await expect.poll(() => page.evaluate(() => window.scrollSamples.length)).toBe(4);
  const samples = await page.evaluate(() => window.scrollSamples);
  expect(new Set(samples.map(Math.round)).size).toBeGreaterThan(1);
  await page.setViewportSize({ width: 390, height: 900 });
  const target = page.locator('#engine');
  await expect.poll(() => target.evaluate(el => Math.round(el.getBoundingClientRect().top))).toBeGreaterThanOrEqual(0);
  await expect.poll(() => target.evaluate(el => Math.round(el.getBoundingClientRect().top))).toBeLessThanOrEqual(140);
  await expect(target).toBeFocused();
});

test('in the deck a contents jump lands on its sheet at once, without gliding through the ones between', async ({ page }) => {
  await page.goto('./');
  test.skip(!(await sheets(page)), 'Only sheets are a deck.');
  const target = page.locator('#engine');
  await page.getByRole('link', { name: '03 엔진 수명' }).press('Enter');
  // From the first frame on, the sheet is in place and stays there (chapters above may still settle their height;
  // the page is re-pinned to the sheet, so scrollY may change but the sheet does not move).
  const tops = await page.evaluate(async () => {
    const out: number[] = [];
    for (let i = 0; i < 30; i++) {
      await new Promise(requestAnimationFrame);
      out.push(Math.round(document.querySelector('#engine')!.getBoundingClientRect().top));
    }
    return out;
  });
  for (const top of tops) expect(top).toBeLessThanOrEqual(140);
  for (const top of tops) expect(top).toBeGreaterThanOrEqual(0);
  await expect(target).toBeFocused();
});

test('each contents click lands on its chapter the first time, and a reload starts at the top', async ({ page }) => {
  await page.goto('./');
  const landing = (id: string) => page.locator(id).evaluate(el =>
    Math.abs(Math.round(el.getBoundingClientRect().top - parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop))));
  for (const id of ['#engine', '#nutrition', '#archive', '#agriculture']) {
    // The masthead hides while reading down; a short scroll up brings the contents back, as a reader would.
    await page.evaluate(() => window.scrollBy({ top: -200, behavior: 'instant' }));
    await expect(page.locator('.masthead')).not.toHaveClass(/is-scroll-hidden/);
    await page.locator(`.story-nav a[href="${id}"]`).click();
    await expect.poll(() => landing(id), { timeout: 2000 }).toBeLessThanOrEqual(1);
  }
  await page.reload();
  await expect.poll(() => page.evaluate(() => [scrollY, location.hash])).toEqual([0, '']);
});
