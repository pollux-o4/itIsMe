import { expect, test, type Page } from '@playwright/test';
import { isSheetView } from './layout/sheet-view';
import { restOn, showSheetOf } from './layout/deck';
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
  const overflows = await page.locator('.slide .shell').evaluateAll((shells, canvas) => shells.map(shell => {
    const zoom = Number(getComputedStyle(shell).zoom) || 1;
    const box = shell.getBoundingClientRect();
    const name = shell.closest('[id]')?.id ?? '?';
    const index = [...shell.closest('[data-chapter]')!.querySelectorAll('.slide')].indexOf(shell.parentElement!);
    return { sheet: `${name}#${index + 1}`, height: Math.round(box.height / zoom), width: Math.round(shell.scrollWidth) };
  }).filter(sheet => sheet.height > canvas.height || sheet.width > canvas.width), CANVAS);
  expect(overflows).toEqual([]);
});

// The 16:9 view is a deck: every key, wheel gesture or swipe turns exactly one page, and the page only rests on a sheet.
const settled = (page: Page) => expect(page.locator('.leaf.is-turning')).toHaveCount(0);

test('DECK-001 keys turn exactly one page each way', async ({ page }) => {
  await page.setViewportSize(FULL);
  await page.goto('./');
  await page.mouse.click(5, 500); // the stage holds no flow box to click: sheets are fixed
  for (const [key, index] of [['PageDown', 1], ['ArrowDown', 2], ['Space', 3], ['PageUp', 2], ['ArrowUp', 1]] as const) {
    await page.keyboard.press(key);
    await settled(page);
    await restOn(page, index);
  }
});

test('DECK-001 one wheel gesture turns one page, and the page never moves by itself', async ({ page }) => {
  await page.setViewportSize(FULL);
  await page.goto('./');
  const y = () => page.evaluate(() => Math.round(window.scrollY)); // a stage never scrolls
  // A trackpad gesture: many small deltas 16 ms apart (one frame each). Sent from the page because
  // mouse.wheel() waits between calls far longer than a real gesture does.
  const gesture = (deltaY: number) => page.evaluate(async deltaY => {
    for (let i = 0; i < 12; i++) {
      document.elementFromPoint(800, 500)!.dispatchEvent(new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true }));
      await new Promise(resolve => setTimeout(resolve, 16));
    }
  }, deltaY);
  await gesture(40);
  await settled(page);
  await restOn(page, 1);
  await page.waitForTimeout(400);
  expect(await y()).toBe(0);
  await restOn(page, 1);
  await page.waitForTimeout(300); // the gesture has ended
  await gesture(-40);
  await settled(page);
  await restOn(page, 0);
});

// Frame by frame: the page's corner folds over (one motion, no second sheet) with its spine edge fixed, the page
// beneath never moves, and the leaf fades out as it stands edge-on instead of vanishing at full strength.
test('DECK-002 a turning page folds from its corner about a still spine over a still page beneath', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize(FULL);
  await page.goto('./');
  await page.mouse.click(5, 500); // the stage holds no flow box to click: sheets are fixed
  const frames = await page.evaluate(async () => {
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true, cancelable: true }));
    const out: { leaf: string; spine: number; width: number; under: number; seen: number; moving: boolean }[] = [];
    while (document.querySelector('.leaf.is-turning')) {
      const turning = document.querySelector('.leaf.is-turning')!;
      const moving = (turning.getAnimations()[0]?.currentTime ?? 0) as number > 0;
      const leaf = turning.getBoundingClientRect();
      const front = turning.querySelector('.shell')!.getBoundingClientRect();
      const under = document.querySelectorAll('.slide')[1].getBoundingClientRect().top;
      out.push({ leaf: `${Math.round(leaf.left)},${Math.round(leaf.top)}`, spine: Math.round(front.left - leaf.left), width: front.width / leaf.width, under: Math.round(under), seen: Number(getComputedStyle(turning).opacity), moving });
      await new Promise(requestAnimationFrame);
    }
    return out;
  });
  expect(frames.length).toBeGreaterThan(10);
  expect(new Set(frames.map(frame => frame.leaf)).size).toBe(1);
  // The leaf is drawn over its own page before anything moves; from the first moving frame the next page lies beneath.
  expect(frames[0].moving).toBe(false);
  expect(new Set(frames.filter(frame => frame.moving).map(frame => frame.under))).toEqual(new Set([CHROME.top]));
  for (const frame of frames.filter(frame => frame.seen > 0.5)) expect(Math.abs(frame.spine)).toBeLessThanOrEqual(2);
  expect(frames.at(-1)!.seen).toBeLessThan(0.5);
});

// Lifting the page into a leaf must not re-sample it: the page keeps its rect to the pixel and the flat part stays a 2D
// transform (a 3D one, or a fractional origin, re-rasterises the text and it visibly blurs and jolts as a turn starts).
// It is never moved in the document either: a moved page restarts its CSS animations (a title vanishes and arrives again).
test('DECK-002 lifting a page into a leaf keeps it in place, pixel-aligned and flat', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize(FULL);
  await page.goto('./');
  const result = await page.evaluate(async () => {
    const shell = document.querySelectorAll('.slide')[0].querySelector<HTMLElement>('.shell')!;
    const rest = shell.getBoundingClientRect();
    const parent = shell.parentElement;
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true, cancelable: true }));
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    document.querySelectorAll('.leaf.is-turning, .leaf.is-turning *').forEach(part => part.getAnimations().forEach(animation => { animation.pause(); animation.currentTime = 0; }));
    const lifted = shell.getBoundingClientRect();
    const unclip = shell.parentElement!;
    const flat = [unclip.parentElement!, unclip].map(part => getComputedStyle(part).transform);
    const eye = getComputedStyle(document.querySelector('.leaf.is-turning')!).perspective; // perspective here would put the flat page in 3D
    const kept = shell.parentElement === parent;
    return { rest: [rest.left, rest.top, rest.width, rest.height], lifted: [lifted.left, lifted.top, lifted.width, lifted.height], flat, eye, kept };
  });
  expect(result.kept).toBe(true);
  expect(result.lifted.map(v => Math.round(v * 100) / 100)).toEqual(result.rest.map(v => Math.round(v * 100) / 100));
  expect(result.eye).toBe('none');
  for (const transform of result.flat) expect(transform).not.toContain('matrix3d');
});

// 120 fps: a turn animates only transform and opacity, plus the clip of the flat page, which is never transformed so its
// text stays on its pixels (a transformed page is resampled on a 125% screen and blurs as a turn starts).
test('DECK-003 a page turn animates only composited properties and the flat page\'s clip', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize(FULL);
  await page.goto('./');
  const props = await page.evaluate(async () => {
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true, cancelable: true }));
    await new Promise(requestAnimationFrame);
    const turning = document.querySelector('.leaf.is-turning')!;
    return [...new Set(turning.getAnimations({ subtree: true }).flatMap(animation =>
      (animation.effect as KeyframeEffect).getKeyframes().flatMap(frame =>
        Object.keys(frame).filter(key => !['offset', 'computedOffset', 'easing', 'composite'].includes(key)))))];
  });
  expect(props.length).toBeGreaterThan(0);
  for (const prop of props) expect(['transform', 'opacity', 'clipPath']).toContain(prop);
});

// The masthead tone follows the page shown: while the light page still covers the screen it stays light.
test('DECK-007 crossing into a night chapter keeps the chrome light until the night page shows', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize(FULL);
  await page.goto('./');
  const tones = await page.evaluate(async () => {
    const slides = [...document.querySelectorAll<HTMLElement>('.slide')];
    const night = slides.findIndex(slide => slide.closest('.is-night'));
    const masthead = document.querySelector<HTMLElement>('.masthead')!;
    window.dispatchEvent(new CustomEvent('deck:show', { detail: slides[night - 1] }));
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true, cancelable: true }));
    const early: boolean[] = [];
    for (let i = 0; i < 3; i++) { await new Promise(requestAnimationFrame); early.push(masthead.classList.contains('on-night')); }
    return early;
  });
  expect(tones).toEqual([false, false, false]);
  await expect(page.locator(".masthead")).toHaveClass(/on-night/);
});

// A 16:9 sheet never scrolls: opened details cover the sheet within its canvas, and the next wheel turns the page.
test('DECK-008 an opened sheet stays one screen and the wheel turns the page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(FULL);
  await page.goto('./');
  const sheet = page.locator('.slide', { has: page.locator('.case-disclosure') }).first();
  await expect(page.locator('.story-main > [data-chapter]:not(.is-rendered)')).toHaveCount(0);
  await showSheetOf(sheet);
  const index = await page.locator('.slide').evaluateAll((all, ) => all.findIndex(slide => slide.hasAttribute('data-deck')));
  await sheet.locator('.case-disclosure > summary').click();
  // The opened details fit the canvas: nothing in them overflows and the page keeps its 16:9 size.
  expect(await sheet.locator('.case-disclosure').evaluate(details => details.scrollHeight <= details.clientHeight)).toBe(true);
  expect(await sheet.locator('.shell').evaluate(shell => Math.round(shell.getBoundingClientRect().height / Number(getComputedStyle(shell).zoom || 1)))).toBe(CANVAS.height);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(FULL.height);
  await page.mouse.move(800, 500);
  await page.mouse.wheel(0, 120);
  await restOn(page, index + 1);
  expect(await sheet.evaluate(slide => slide.scrollTop)).toBe(0);
});

// The deck is a stage (deck.ts): turning, wheeling or following a contents link never scrolls the document.
test('DECK-009 nothing ever scrolls: the deck is a stage with one sheet on it', async ({ page }) => {
  await page.setViewportSize(FULL);
  await page.goto('./');
  const state = () => page.evaluate(() => ({
    y: scrollY, length: document.documentElement.scrollHeight, onStage: document.querySelectorAll('.slide[data-deck]').length,
  }));
  const still = { y: 0, length: FULL.height, onStage: 1 };
  expect(await state()).toEqual(still);
  await page.mouse.click(5, 500);
  for (const key of ['PageDown', 'PageDown', 'PageUp']) { await page.keyboard.press(key); expect(await state()).toEqual(still); }
  await page.mouse.move(800, 500);
  await page.mouse.wheel(0, 300);
  expect(await state()).toEqual(still);
  await page.locator('.story-nav a[href="#engine"]').click();
  await restOn(page, await page.locator('.slide').evaluateAll(all => all.indexOf(document.querySelector('#engine .slide')!)));
  expect(await state()).toEqual(still);
});

test('DECK-005 reduced motion turns pages at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(FULL);
  await page.goto('./');
  await page.mouse.click(5, 500); // the stage holds no flow box to click: sheets are fixed
  await page.keyboard.press('PageDown');
  await restOn(page, 1);
});

// Case details cover their sheet instead (DECK-008); an archive row opens in place.
test('opening an archive row keeps the row in place, and closing returns the sheet', async ({ page }) => {
  await page.setViewportSize(FULL);
  await page.goto('./');
  // Later chapters render in idle slices (render-budget.ts); measure once the whole story is laid out.
  await expect(page.locator('.story-main > [data-chapter]:not(.is-rendered)')).toHaveCount(0);
  for (const sheet of [page.locator('#archive .slide').nth(1)]) {
    await showSheetOf(sheet);
    const summary = sheet.locator('summary').last();
    const top = () => summary.evaluate(el => Math.round(el.getBoundingClientRect().top));
    const before = await top();
    await summary.click();
    await expect(summary.locator('..')).toHaveAttribute('open', '');
    await expect.poll(top).toBe(before);
    await summary.click();
    await expect.poll(top).toBe(before);
    expect(await sheet.evaluate(el => Math.round(el.getBoundingClientRect().top))).toBe(CHROME.top);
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
  const isSheet = () => isSheetView(page);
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

  // On a portrait screen a chosen sheet would shrink text far below the minimum, so the story flows at readable
  // size; the choice is kept for the next landscape screen.
  await page.evaluate(() => localStorage.setItem('itisme:view', 'sheet'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect.poll(isSheet).toBe(false);
  expect(await page.locator('.hero .about-thesis').evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(MIN_SCREEN_TEXT);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect.poll(isSheet).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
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
    zoom: Number(getComputedStyle(document.querySelector('.slide .shell')!).zoom),
    shellWidth: getComputedStyle(document.querySelector('.slide .shell')!).width,
  }));
  expect(layout.trackColumns).toBe(2);
  expect(layout.shellWidth).toBe(`${CANVAS.width}px`);
  expect(layout.zoom).toBeCloseTo(718 / CANVAS.width, 2);
});
