import type { Page } from '@playwright/test';

/**
 * Brings the story page to its resting state, the one every layout check and screenshot reads:
 * motion reduced, fonts in, every sheet laid out (render-budget releases them in idle slices),
 * and every image (lazy ones too) decoded or failed.
 */
export async function settleStory(page: Page, path = './') {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(path);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => !document.querySelector('.story-main .slide:not(.is-rendered)'));
  await page.evaluate(async () => {
    const images = [...document.images];
    for (const image of images) image.loading = 'eager';
    await Promise.all(images.map(image => image.decode().catch(() => {})));
  });
}

/** Waits until every timed animation has ended; looping and scroll-driven ones never do. */
export const animationsDone = (page: Page) =>
  page.evaluate(async () => {
    const timed = document.getAnimations().filter(a => a.timeline === document.timeline && a.effect?.getComputedTiming().iterations !== Infinity);
    await Promise.all(timed.map(a => a.finished.catch(() => {})));
  });
