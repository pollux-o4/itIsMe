import { expect, test, type Page } from '@playwright/test';
import { isSheetView } from './layout/sheet-view';
import { renderAll, restOn, showSheetOf } from './layout/deck';
import { CANVAS, CHROME, MEDIA, MIN_SCREEN_TEXT, MIN_VIEWPORT } from '../../src/lib/sheet';

// A viewport that shows the canvas at full size.
const FULL = { width: CANVAS.width + CHROME.side, height: CANVAS.height + CHROME.top };

// ADR-0002: on landscape screens every sheet is a 1600x900 canvas and its closed content fits inside it.
test('every sheet fits its 16:9 canvas with nothing past its edges', async ({ page }) => {
  await page.setViewportSize(FULL);
  await page.goto('./');
  await renderAll(page);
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
  expect(await y()).toBe(0);
  await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 200))); // wheel silence that ends a gesture (deck/intent.ts)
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
  // The turn's own clock is moved by hand, so what is seen does not depend on how fast this machine draws.
  const frames = await page.evaluate(async () => {
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true, cancelable: true }));
    const turning = document.querySelector('.leaf.is-turning')!;
    const animations = turning.getAnimations({ subtree: true }).filter(animation => !(animation instanceof CSSAnimation || animation instanceof CSSTransition));
    const look = () => {
      const leaf = turning.getBoundingClientRect();
      const front = turning.querySelector('.shell')!.getBoundingClientRect();
      const under = document.querySelectorAll('.slide')[1].getBoundingClientRect().top;
      return { leaf: `${Math.round(leaf.left)},${Math.round(leaf.top)}`, spine: Math.round(front.left - leaf.left), under: Math.round(under), seen: Number(getComputedStyle(turning).opacity) };
    };
    const states = animations.map(animation => animation.playState);
    const end = Number(animations[0].effect!.getComputedTiming().endTime);
    const steps = Array.from({ length: 32 }, (_, i) => {
      for (const animation of animations) { animation.pause(); animation.currentTime = (end * i) / 32; }
      return look();
    });
    return { waits: states.every(state => state === 'paused'), steps };
  });
  // The leaf is drawn over its own page before anything moves, with the next page already beneath it.
  expect(frames.waits).toBe(true);
  expect(new Set(frames.steps.map(step => step.leaf)).size).toBe(1);
  expect(new Set(frames.steps.map(step => step.under))).toEqual(new Set([CHROME.top]));
  for (const step of frames.steps) expect(Math.abs(step.spine)).toBeLessThanOrEqual(2);
  expect(frames.steps[0].seen).toBe(1);
  expect(frames.steps.at(-1)!.seen).toBeLessThanOrEqual(1);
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

// The clip of the flat page and the back meet at the fold only while they share one moment. An animation left running is
// free to go to the compositor, a frame ahead of the clip, and the old page then shows as a strip beyond the fold.
test('DECK-002 every part of a turning leaf moves on one clock', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize(FULL);
  await page.goto('./');
  for (const key of ['PageDown', 'PageUp']) {
    const frames = await page.evaluate(async key => {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      const turning = document.querySelector('.leaf.is-turning')!;
      const seen: { running: number; times: number[] }[] = [];
      while (turning.classList.contains('is-turning')) {
        const parts = [turning, ...turning.querySelectorAll('.leaf-clip, .leaf-unclip, .leaf-verso, .leaf-crease, .leaf-cast, .leaf-under')]
          .flatMap(part => part.getAnimations()).filter(animation => !(animation instanceof CSSAnimation || animation instanceof CSSTransition));
        seen.push({ running: parts.filter(part => part.playState === 'running').length, times: [...new Set(parts.map(part => Number(part.currentTime)))] });
        await new Promise(requestAnimationFrame);
      }
      return seen;
    }, key);
    expect(new Set(frames.flatMap(frame => frame.times)).size).toBeGreaterThan(2); // it did move
    for (const frame of frames) {
      expect(frame.running).toBe(0);
      expect(frame.times.length).toBeLessThanOrEqual(1);
    }
    await settled(page);
  }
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

// One tone through the deck: the masthead never changes colour as pages turn, so it can never flash.
test('DECK-007 the chrome keeps one tone through the whole deck', async ({ page }) => {
  await page.setViewportSize(FULL);
  await page.goto('./');
  const colours = await page.evaluate(async () => {
    const masthead = document.querySelector<HTMLElement>('.masthead')!;
    const seen = new Set<string>();
    for (const slide of document.querySelectorAll<HTMLElement>('.slide')) {
      window.dispatchEvent(new CustomEvent('deck:show', { detail: slide }));
      for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
      seen.add(`${getComputedStyle(masthead).backgroundColor} ${getComputedStyle(masthead).color}`);
    }
    return [...seen];
  });
  expect(colours).toHaveLength(1);
});

// A 16:9 sheet never scrolls: opened details cover the sheet within its canvas, and the next wheel turns the page.
test('DECK-008 an opened sheet stays one screen and the wheel turns the page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(FULL);
  await page.goto('./');
  const sheet = page.locator('.slide', { has: page.locator('.case-disclosure') }).first();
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

const position = (page: Page) => page.locator('[data-deck-position]');
const open = async (page: Page, size = FULL) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(size);
  await page.goto('./');
};

test('DECK-001 a swipe sideways or up turns forward, and back the other way', async ({ page }) => {
  await open(page);
  const swipe = (dx: number, dy: number) => page.evaluate(([dx, dy]) => {
    const target = document.elementFromPoint(800, 500)!;
    const at = (x: number, y: number) => [new Touch({ identifier: 1, target, clientX: x, clientY: y })];
    target.dispatchEvent(new TouchEvent('touchstart', { touches: at(800, 500), bubbles: true }));
    for (const part of [0.5, 1, 1.5]) target.dispatchEvent(new TouchEvent('touchmove', { touches: at(800 + dx * part, 500 + dy * part), bubbles: true, cancelable: true }));
  }, [dx, dy]);
  for (const [dx, dy, index] of [[-90, 10, 1], [0, -90, 2], [90, -10, 1], [10, 90, 0]]) {
    await swipe(dx, dy);
    await restOn(page, index);
  }
});

test('DECK-010 the masthead counts the sheets and turns them; DECK-011 Home and End go to the ends', async ({ page }) => {
  await open(page);
  const count = await page.locator('.slide').count();
  const [back, next] = [page.getByRole('button', { name: '이전 장' }), page.getByRole('button', { name: '다음 장' })];
  await expect(position(page)).toHaveText(`1 / ${count}`);
  await expect(back).toBeDisabled();
  await next.click();
  await expect(position(page)).toHaveText(`2 / ${count}`);
  await back.click();
  await restOn(page, 0);
  await page.keyboard.press('End');
  await expect(position(page)).toHaveText(`${count} / ${count}`);
  await expect(next).toBeDisabled();
  await page.keyboard.press('Home');
  await restOn(page, 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(position(page)).toBeHidden();
});

// A text fragment runs the browser's own find, so this is the real beforematch, not a dispatched one.
test('DECK-012 the browser finds text on a sheet off stage and brings the sheet', async ({ page }) => {
  await page.setViewportSize(FULL);
  await page.goto(`./#:~:text=${encodeURIComponent('다음 문제를 함께 풀고')}`);
  await restOn(page, await page.locator('.slide').count() - 1);
});

test('DECK-013 only the sheet shown and its neighbours load their pictures', async ({ page }) => {
  await open(page);
  const loaded = () => page.locator('.slide').evaluateAll(all => all.flatMap((sheet, i) =>
    [...sheet.querySelectorAll('img')].some(image => image.currentSrc) ? [i] : []));
  const withPictures = await page.locator('.slide').evaluateAll(all => all.flatMap((sheet, i) => sheet.querySelector('img') ? [i] : []));
  await expect.poll(loaded).toEqual(withPictures.filter(i => i <= 1));
  await page.keyboard.press('PageDown');
  await expect.poll(loaded).toEqual(withPictures.filter(i => i <= 2));
});

test('DECK-014 a point\'s picture grows to the first of its limits: column, height or text cap', async ({ page }) => {
  await open(page);
  const off = await page.locator('.evidence .exhibit-frame').evaluateAll(frames => frames.flatMap(frame => {
    window.dispatchEvent(new CustomEvent('deck:show', { detail: frame }));
    const style = getComputedStyle(frame), px = (name: string) => parseFloat(style.getPropertyValue(name));
    const row = frame.closest('.evidence')!.getBoundingClientRect(), { width, left } = frame.getBoundingClientRect();
    const zoom = Number(getComputedStyle(frame.closest('.shell')!).zoom);
    const column = (row.width / zoom - 11 * 28) / 12 * 8 + 7 * 28;
    const limit = Math.min(column, px('--picture-room') * px('--ratio'), px('--cap-sheet'));
    return Math.abs(width / zoom - limit) > 2 || left < row.left ? [`${frame.querySelector('img')!.alt}: ${width / zoom} of ${limit}`] : [];
  }));
  expect(off).toEqual([]);
});

test('DECK-015 resizing between scrolling and the deck keeps the sheet being read', async ({ page }) => {
  await open(page, { width: 1000, height: 900 });
  const sheet = page.locator('#engine .slide').nth(1);
  await sheet.evaluate(element => element.scrollIntoView({ block: 'start', behavior: 'instant' }));
  await expect.poll(() => sheet.evaluate(element => Math.abs(element.getBoundingClientRect().top) < 200)).toBe(true);
  await page.evaluate(() => new Promise(requestAnimationFrame));
  await page.setViewportSize(FULL);
  await expect(sheet).toHaveAttribute('data-deck', '');
  await page.setViewportSize({ width: 1000, height: 900 });
  await expect.poll(() => sheet.evaluate(element => Math.abs(element.getBoundingClientRect().top) < 200)).toBe(true);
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
  await renderAll(page);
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
  await expect(page.locator('.view-panel [data-choice="flow"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.view-panel [data-choice="sheet"]').click();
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
  await page.locator('.view-panel [data-choice="flow"]').click();
  await expect.poll(isSheet).toBe(false);

  // On a portrait screen a chosen sheet would shrink text far below the minimum, so the story flows at readable
  // size; the choice is kept for the next landscape screen.
  await page.evaluate(() => localStorage.setItem('itisme:view', 'sheet'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect.poll(isSheet).toBe(false);
  expect(await page.locator('.hero .about-strengths dd').first().evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(MIN_SCREEN_TEXT);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect.poll(isSheet).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  await trigger.click();
  const sheetOption = page.locator('.view-panel [data-choice="sheet"]');
  await expect(sheetOption).toHaveAttribute('aria-pressed', 'true');
  // Choosing it there changes nothing on screen, so the panel stays and says when it will.
  await page.locator('.view-panel [data-choice="flow"]').click();
  await trigger.click();
  await expect(sheetOption).not.toContainText('가로에서');
  await sheetOption.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await expect(sheetOption).toContainText('가로에서 보여요');
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(isSheet).toBe(true);
  await expect(sheetOption).not.toContainText('가로에서');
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

// DECK-004: the masthead and the strip round the sheet are one desk; the story stays light on a device set to dark.
test('the masthead lies on the same desk as the sheet, and a dark device changes nothing', async ({ page }) => {
  await page.setViewportSize({ width: 1551, height: 886 });
  const colours = async () => {
    await page.goto('./');
    await expect(page.locator('.slide[data-deck]')).toHaveCount(1);
    return page.evaluate(() => ['.story-body', '.masthead', '.slide[data-deck] .shell'].map(part => getComputedStyle(document.querySelector(part)!).backgroundColor));
  };
  await page.emulateMedia({ colorScheme: 'light' });
  const light = await colours();
  const [desk, masthead, paper] = light;
  expect(masthead).toBe(desk);
  expect(paper).not.toBe(desk);
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await colours()).toEqual(light);
});
