import { expect, test } from '@playwright/test';
import { CANVAS, CHROME, MEDIA, MIN_SCREEN_TEXT, MIN_VIEWPORT } from '../../src/lib/sheet';

// A viewport that shows the canvas at full size.
const FULL = { width: CANVAS.width + CHROME.side, height: CANVAS.height + CHROME.top };

// The canvas is fixed, so one desktop project measures it for all.
test.beforeEach(({}, testInfo) => test.skip(testInfo.project.name !== 'chromium-1440', 'Sheets are measured once on desktop Chromium.'));

// ADR-0002: on landscape screens every sheet is a 1600x900 canvas and its closed content fits inside it.
test('every sheet fits its 16:9 canvas with nothing past its edges', async ({ page }) => {
  await page.setViewportSize(FULL);
  await page.goto('./');
  await page.evaluate(() => document.querySelectorAll('[data-chapter]').forEach(el => el.classList.add('is-rendered')));
  const overflows = await page.locator('.slide > .shell').evaluateAll((shells, canvas) => shells.map(shell => {
    const zoom = Number(getComputedStyle(shell).zoom) || 1;
    const box = shell.getBoundingClientRect();
    const name = shell.closest('[id]')?.id ?? '?';
    const index = [...shell.closest('[data-chapter]')!.querySelectorAll('.slide')].indexOf(shell.parentElement!);
    return { sheet: `${name}#${index + 1}`, height: Math.round(box.height / zoom), width: Math.round(shell.scrollWidth) };
  }).filter(sheet => sheet.height > canvas.height || sheet.width > canvas.width), CANVAS);
  expect(overflows).toEqual([]);
});

test('one arrow or PageDown press moves exactly one sheet', async ({ page }) => {
  await page.setViewportSize(FULL);
  await page.goto('./');
  const top = (index: number) => page.locator('.slide').nth(index).evaluate(slide => Math.round(slide.getBoundingClientRect().top));
  await page.locator('body').click({ position: { x: 5, y: 500 } });
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => top(1)).toBe(CHROME.top);
  await page.keyboard.press('PageDown');
  await expect.poll(() => top(2)).toBe(CHROME.top);
});

test('opening detail grows its sheet downward without moving the row, and closing returns the sheet', async ({ page }) => {
  await page.goto('./');
  for (const sheet of [page.locator('#engine .slide').last(), page.locator('#archive .slide').nth(1)]) {
    await sheet.evaluate(el => el.scrollIntoView());
    const summary = sheet.locator('summary').last();
    const top = () => summary.evaluate(el => Math.round(el.getBoundingClientRect().top));
    const before = await top();
    await summary.click();
    await expect(summary.locator('..')).toHaveAttribute('open', '');
    await expect.poll(top).toBe(before);
    await summary.click();
    await expect.poll(top).toBe(before);
    await expect.poll(() => sheet.evaluate(el => Math.round(el.getBoundingClientRect().top))).toBe(CHROME.top);
  }
});

// The threshold is derived (src/lib/sheet.ts): at the smallest sheet viewport, no visible text is under the screen minimum.
test('at the smallest sheet viewport every visible text stays at the screen minimum', async ({ page }) => {
  await page.setViewportSize(MIN_VIEWPORT);
  await page.goto('./');
  expect(await page.evaluate(query => matchMedia(query).matches, MEDIA.sheet)).toBe(true);
  await page.evaluate(() => document.querySelectorAll('[data-chapter]').forEach(el => el.classList.add('is-rendered')));
  const small = await page.evaluate(min => {
    const found = new Set<string>();
    const walker = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement!;
      if (!node.textContent?.trim() || el.closest('.sr-only') || !el.checkVisibility()) continue;
      // Rendered size: font size times every zoom above it, and the SVG viewBox scale for chart text.
      let size = parseFloat(getComputedStyle(el).fontSize);
      if (el instanceof SVGElement && el.ownerSVGElement?.viewBox.baseVal.width) {
        const svg = el.ownerSVGElement;
        size *= svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
      } else for (let up: Element | null = el; up; up = up.parentElement) size *= Number(getComputedStyle(up).zoom) || 1;
      if (size < min - 0.01) found.add(`${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? ''} ${size.toFixed(1)}px`);
    }
    return [...found];
  }, MIN_SCREEN_TEXT);
  expect(small).toEqual([]);
});

// SPEC 4.1 / ADR-0002: the reader can choose the view; the choice survives a reload on any screen.
test('the view menu grows from its button, switches sheets and flow, and keeps the choice', async ({ page }) => {
  const isSheet = () => page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType.startsWith('y'));
  const trigger = page.locator('.view-trigger');
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('./');
  expect(await isSheet()).toBe(false);

  await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.view-panel [data-choices="view"] [data-choice="flow"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.view-panel [data-choices="view"] [data-choice="sheet"]').click();
  await expect.poll(isSheet).toBe(true);
  await page.reload();
  await expect.poll(isSheet).toBe(true);

  await page.keyboard.press('Escape');
  await trigger.click();
  await page.keyboard.press('Escape');
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await expect(trigger).toBeFocused();

  await page.setViewportSize(FULL);
  await trigger.click();
  await page.locator('.view-panel [data-choices="view"] [data-choice="flow"]').click();
  await expect.poll(isSheet).toBe(false);

  // A portrait screen may choose sheets too: each is fitted to the width and takes only its own height.
  await page.evaluate(() => localStorage.setItem('itisme:view', 'sheet'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect.poll(isSheet).toBe(true);
  const sheet = await page.evaluate(() => document.querySelector('.slide')!.getBoundingClientRect());
  expect(sheet.height).toBeLessThan(844 / 2);
  await trigger.click();
  await expect(page.locator('.view-panel [data-choices="view"] [data-choice="sheet"]')).toHaveAttribute('aria-pressed', 'true');
});

// A printer may impose narrow paper (A4 portrait minus margins is about 720px): paper still gets the desktop sheet,
// never the phone layout, and the whole 1600x900 canvas shrinks onto the page.
test('printing on narrow paper keeps the desktop sheet and fits the canvas to the page', async ({ page }) => {
  await page.setViewportSize({ width: 718, height: 1043 });
  await page.goto('./');
  await page.emulateMedia({ media: 'print' });
  const layout = await page.evaluate(() => ({
    trackColumns: getComputedStyle(document.querySelector('.track')!).gridTemplateColumns.split(' ').length,
    zoom: Number(getComputedStyle(document.querySelector('.slide > .shell')!).zoom),
    shellWidth: getComputedStyle(document.querySelector('.slide > .shell')!).width,
  }));
  expect(layout.trackColumns).toBe(2);
  expect(layout.shellWidth).toBe(`${CANVAS.width}px`);
  expect(layout.zoom).toBeCloseTo(718 / CANVAS.width, 2);
});
