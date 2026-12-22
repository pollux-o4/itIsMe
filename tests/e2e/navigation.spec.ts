import { expect, test } from '@playwright/test';
import { MEDIA } from '../../src/lib/sheet';
import { renderAll } from './layout/deck';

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

test('DECK-006 in the deck a contents jump lands on its sheet at once, without gliding through the ones between', async ({ page }) => {
  await page.goto('./');
  test.skip(!(await sheets(page)), 'Only sheets are a deck.');
  const target = page.locator('#engine');
  // Every scroll event's sheet position: a glide passes through many, a jump only one.
  await page.evaluate(() => {
    const samples: number[] = [];
    Object.assign(window, { samples });
    window.addEventListener('scroll', () => samples.push(Math.round(document.querySelector('#engine')!.getBoundingClientRect().top)), { passive: true });
  });
  await page.getByRole('link', { name: '03 엔진 수명' }).press('Enter');
  // Wait for the sheet to rest at the masthead; chapters above may still settle height while re-pinned.
  await expect.poll(() => target.evaluate(el => Math.round(el.getBoundingClientRect().top))).toBeGreaterThanOrEqual(0);
  await expect.poll(() => target.evaluate(el => Math.round(el.getBoundingClientRect().top))).toBeLessThanOrEqual(140);
  const samples = await page.evaluate(() => (window as unknown as { samples: number[] }).samples);
  expect(new Set(samples).size).toBeLessThanOrEqual(1);
  await expect(target).toBeFocused();
});

test('each contents click lands on its chapter the first time, and a reload starts at the top', async ({ page }) => {
  // Where a click lands, not how it travels (the gradual test above covers motion): instant motion keeps this off the clock.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  // In a deck the chapter lands as its first sheet on stage (0 when it does); in flow, at the scroll padding.
  const landing = (id: string) => page.locator(id).evaluate(el => {
    const staged = document.querySelector('html[data-stage] .slide[data-deck]');
    if (staged && getComputedStyle(document.documentElement).getPropertyValue('--sheet-paged').trim() === '1') return staged === el.querySelector('.slide') ? 0 : 999;
    return Math.abs(Math.round(el.getBoundingClientRect().top - parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)));
  });
  for (const id of ['#engine', '#nutrition', '#archive', '#agriculture']) {
    // The masthead hides while reading down; a short scroll up brings the contents back, as a reader would.
    // A reader scrolls up in many small moves, and their touch lets go of the landing the page still holds in place.
    await expect(async () => {
      await page.evaluate(async () => {
        window.dispatchEvent(new PointerEvent('pointerdown'));
        window.scrollBy({ top: -40, behavior: 'instant' });
        for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame); // the scroll, and the jump before it, are heard
      });
      await expect(page.locator('.masthead')).not.toHaveClass(/is-scroll-hidden/, { timeout: 100 });
      // A late scroll event of the jump may hide it again before the click: then the reader scrolls up once more.
      await page.locator(`.story-nav a[href="${id}"]`).click({ timeout: 1000 });
    }).toPass({ intervals: [50] });
    await expect.poll(() => landing(id), { timeout: 2000 }).toBeLessThanOrEqual(1);
  }
  await page.reload();
  await expect.poll(() => page.evaluate(() => [scrollY, location.hash])).toEqual([0, '']);
});

// Sheets above are laid out in idle slices, or a disclosure above opens: the browser corrects the scroll position, and
// the masthead the reader just called back must not leave because of it.
test('the masthead stays while layout above the reader changes', async ({ page }) => {
  await page.goto('./');
  test.skip(await sheets(page), 'A deck never scrolls.');
  await renderAll(page);
  const stayed = await page.evaluate(async () => {
    const frames = async (n: number) => { while (n--) await new Promise(requestAnimationFrame); };
    const masthead = document.querySelector('.masthead')!;
    const chapter = document.querySelector<HTMLElement>('#nutrition .slide')!;
    window.scrollTo({ top: document.querySelector('#engine')!.getBoundingClientRect().top + scrollY, behavior: 'instant' });
    await frames(3);
    for (let i = 0; i < 3; i++) { window.scrollBy({ top: -40, behavior: 'instant' }); await frames(2); }
    const seen = [!masthead.classList.contains('is-scroll-hidden')];
    for (const height of ['300px', '900px', '0px']) { chapter.style.paddingTop = height; await frames(4); seen.push(!masthead.classList.contains('is-scroll-hidden')); }
    return seen;
  });
  expect(stayed).toEqual([true, true, true, true]);
});
