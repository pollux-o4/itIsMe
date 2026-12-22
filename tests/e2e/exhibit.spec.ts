import { bring } from './layout/deck';
import { expect, test } from '@playwright/test';
import { CANVAS, CHROME } from '../../src/lib/sheet';

// SPEC 2.11: a mark's number sits beside the picture, covering none of it, and a key's number sits on its line.
const measure = () => {
  const area = (a: DOMRect, b: { left: number; right: number; top: number; bottom: number }) =>
    Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  const problems: string[] = [];
  document.querySelectorAll<HTMLElement>('.evidence .exhibit').forEach((figure, n) => {
    if (!figure.getClientRects().length) return;
    const tile = figure.closest('.evidence')!.getBoundingClientRect();
    const frame = figure.querySelector('.exhibit-frame')!.getBoundingClientRect();
    const claim = figure.closest('.evidence')!.querySelector('.evidence-claim')?.getBoundingClientRect();
    const caption = figure.querySelector('figcaption')!.getBoundingClientRect();
    const marks = [...figure.querySelectorAll<HTMLElement>('.exhibit-mark')];
    marks.forEach((mark, i) => {
      const badge = mark.querySelector('b')!.getBoundingClientRect();
      if (badge.left < tile.left || badge.right > tile.right || badge.top < tile.top || badge.bottom > tile.bottom) problems.push(`figure ${n} mark ${i + 1}: number leaves its tile`);
      if (area(badge, frame) > 0) problems.push(`figure ${n} mark ${i + 1}: number covers the picture`);
      if (area(badge, caption) > 0) problems.push(`figure ${n} mark ${i + 1}: number covers the caption`);
      if (claim && area(badge, claim) > 0) problems.push(`figure ${n} mark ${i + 1}: number covers the claim`);
      marks.forEach((other, j) => {
        if (j > i && area(badge, other.querySelector('b')!.getBoundingClientRect()) > 0) problems.push(`figure ${n}: numbers ${i + 1} and ${j + 1} overlap`);
      });
    });
    figure.querySelectorAll<HTMLElement>('.exhibit-keys li').forEach((key, i) => {
      const text = [...key.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.textContent!.trim())!;
      const range = document.createRange();
      range.setStart(text, 0);
      range.setEnd(text, 1);
      const line = range.getClientRects()[0];
      const badge = key.querySelector('b')!.getBoundingClientRect();
      const offset = (badge.top + badge.bottom) / 2 - (line.top + line.bottom) / 2;
      if (Math.abs(offset) > 1) problems.push(`figure ${n} key ${i + 1}: number is ${offset.toFixed(1)}px off its line`);
    });
  });
  return problems;
};

test('figure numbers stay off the picture and on their key lines', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => document.querySelectorAll('[data-chapter]').forEach(el => el.classList.add('is-rendered')));
  expect(await page.evaluate(measure)).toEqual([]);
});

test('figure numbers hold on 16:9 sheets too', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-1440', 'One desktop project measures the sheet canvas.');
  await page.setViewportSize({ width: CANVAS.width + CHROME.side, height: CANVAS.height + CHROME.top });
  await page.goto('./');
  await page.evaluate(() => document.querySelectorAll('[data-chapter]').forEach(el => el.classList.add('is-rendered')));
  expect(await page.evaluate(measure)).toEqual([]);
});

test('in the viewer, numbers sit on the mat beside the picture', async ({ page }, testInfo) => {
  test.skip(!['chromium-1440', 'chromium-390'].includes(testInfo.project.name), 'One wide and one narrow screen.');
  // Layout, not motion: a picture scrolled into view between sheets would sit on a page mid-turn (slides.css).
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const frames = page.locator('.evidence .exhibit:has(.exhibit-mark)');
  for (let i = 0; i < await frames.count(); i++) {
    await bring(frames.nth(i));
    await frames.nth(i).locator('.exhibit-zoom').click();
    await expect(page.locator('.viewer[open]')).toBeVisible();
    await page.waitForTimeout(600);
    const problems = await page.evaluate(() => {
      const area = (a: DOMRect, b: DOMRect) =>
        Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      const stage = document.querySelector('.viewer-stage')!.getBoundingClientRect();
      const picture = document.querySelector('.viewer-picture')!.getBoundingClientRect();
      return [...document.querySelectorAll('.viewer-picture .exhibit-mark b')].flatMap((badge, n) => {
        const box = badge.getBoundingClientRect();
        return [
          ...(area(box, picture) > 0 ? [`number ${n + 1} covers the picture`] : []),
          ...(area(box, stage) < box.width * box.height - 1 ? [`number ${n + 1} is clipped by the stage`] : []),
        ];
      });
    });
    expect(problems, `figure ${i}`).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(page.locator('.viewer[open]')).toHaveCount(0);
  }
});
