import type { Page } from '@playwright/test';

/** Whether the story is showing 16:9 sheets: sheets lay each .slide out as a grid, flow leaves it a plain block. */
export const isSheetView = (page: Page) => page.evaluate(() => getComputedStyle(document.querySelector('.slide')!).display === 'grid');
