import type { Page } from '@playwright/test';

/**
 * Brings the story page to its resting state, the one every layout check and screenshot reads:
 * motion reduced, fonts in, every chapter laid out (render-budget releases them in idle slices),
 * and every image (lazy ones too) decoded or failed.
 */
export async function settleStory(page: Page, path = './') {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(path);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => !document.querySelector('.story-main > [data-chapter]:not(.is-rendered)'));
  await page.evaluate(async () => {
    const images = [...document.images];
    for (const image of images) image.loading = 'eager';
    await Promise.all(images.map(image => image.decode().catch(() => {})));
  });
}
