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
  for (const id of ['#engine', '#nutrition', '#timeline', '#archive', '#agriculture']) {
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

test('a phone shows every chapter link without scrolling the row', async ({ page }) => {
  await page.goto('./');
  for (const width of [320, 360, 390, 430]) {
    await page.setViewportSize({ width, height: 800 });
    await expect.poll(() => page.locator('.story-nav').evaluate(nav => nav.scrollWidth - nav.clientWidth), { message: `${width}px` }).toBeLessThanOrEqual(0);
  }
});

test('on an upright phone the chapters float at the bottom, leave while reading down and return upward', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  // Reading is measured from the first frame drawn; a slow machine may scroll before it, and that move has no start.
  await expect(page.locator('.reading-progress span')).toHaveAttribute('style', /scaleX/);
  const nav = page.locator('.story-nav');
  const brand = page.locator('.brand');
  const top = (part: typeof nav) => part.evaluate(el => el.getBoundingClientRect().top);
  const bottom = (part: typeof nav) => part.evaluate(el => el.getBoundingClientRect().bottom);
  const shown = async () => {
    await expect.poll(() => bottom(nav)).toBeLessThanOrEqual(844);
    await expect.poll(() => top(nav)).toBeGreaterThan(740);
    await expect.poll(() => top(brand)).toBeGreaterThanOrEqual(0);
  };
  await shown();
  await page.evaluate(() => window.scrollTo({ top: 600, behavior: 'instant' }));
  await expect.poll(() => top(nav)).toBeGreaterThanOrEqual(844);
  await expect.poll(() => bottom(brand)).toBeLessThanOrEqual(0);
  await page.evaluate(() => window.scrollTo({ top: 500, behavior: 'instant' }));
  await shown();
});

test('the reading settings open whole on a small phone', async ({ page }) => {
  await page.goto('./');
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 700 });
    const trigger = page.locator('.view-trigger');
    await trigger.click();
    const panel = await page.locator('.view-panel').boundingBox();
    expect(panel!.x, `${width}px`).toBeGreaterThanOrEqual(0);
    expect(panel!.x + panel!.width).toBeLessThanOrEqual(width);
    await trigger.click();
  }
});
