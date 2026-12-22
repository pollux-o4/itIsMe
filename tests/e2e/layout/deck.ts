import { expect, type Locator, type Page } from '@playwright/test';

// A deck is a stage (src/scripts/story/shared/deck.ts): one sheet is on stage at a time and nothing scrolls.

/** The index of the sheet on stage. */
export const shownIndex = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll('.slide')].findIndex(slide => slide.hasAttribute('data-deck')));

/** Waits until no page is turning and sheet `index` is on stage. */
export const restOn = async (page: Page, index: number) => {
  await expect(page.locator('.leaf.is-turning')).toHaveCount(0);
  await expect.poll(() => shownIndex(page)).toBe(index);
};

/** Puts on stage the sheet holding `target`, through the deck's own request (deck:show). */
export const showSheetOf = (target: Locator) =>
  target.evaluate(element => window.dispatchEvent(new CustomEvent('deck:show', { detail: element })));

/** Brings `target` in front of the reader in either view: its sheet on stage in a deck, scrolled into view in flow. */
export const bring = async (target: Locator) => {
  await showSheetOf(target);
  await target.scrollIntoViewIfNeeded();
};

/** Lays the whole story out now instead of one sheet per idle slice (render-budget.ts), for checks that measure it all. */
export const renderAll = (page: Page) =>
  page.evaluate(() => document.querySelectorAll('[data-chapter], .slide').forEach(part => part.classList.add('is-rendered')));
