import { listenForTurns } from './input';
import { foldKeyframes, leafOf } from './page-leaf';
import { initializePagerControls } from './pager-controls';
import { stockNeighbours } from './stock';
import { createTurner } from './turner';
import { isDeck, leaveDeck, parkSheets, sheetOf, sheets, SHOW, showSheet, shownSheet } from '../shared/deck';
import { STAGE_ATTRIBUTE } from '../../../lib/preferences';

// Landscape sheets (ADR-0002) are a deck on a stage (shared/deck.ts): every sheet sits fixed in one place and one is
// shown, so turning a page moves nothing but the page. This module only composes the parts, each with one reason to
// change: input.ts decides what a gesture means, turner.ts moves the page, pager-controls.ts shows where the reader is,
// stock.ts loads what comes next.

export function initializeDeck(signal: AbortSignal) {
  const turner = createTurner(signal);
  listenForTurns(turner.go, signal);
  initializePagerControls(turner.go, signal);
  stockNeighbours(signal);

  const show = (sheet: HTMLElement | null) => {
    if (sheet && isDeck() && sheet !== shownSheet()) { turner.land(); showSheet(sheet); }
  };
  // Any part of the page can ask for the sheet holding an element; the browser's find asks for one off stage.
  window.addEventListener(SHOW, event => {
    if (event instanceof CustomEvent && event.detail instanceof Element) show(sheetOf(event.detail));
  }, { signal });
  document.addEventListener('beforematch', event => show((event.target as Element).closest('.slide')), { signal });

  // Crossing between deck and flow on a resize keeps the reader's sheet (a view switch does the same, choices.ts). By the
  // time a resize is heard the sheets are already fixed in one place, so in flow the sheet on the reading line, a third
  // down the screen, is noted as it is read.
  let reading: Element | null = null;
  const line = new IntersectionObserver(entries => {
    if (!isDeck()) reading = entries.find(entry => entry.isIntersecting)?.target ?? reading;
  }, { rootMargin: '-33% 0px -66% 0px' });
  sheets().forEach(sheet => line.observe(sheet));
  signal.addEventListener('abort', () => line.disconnect(), { once: true });
  const follow = () => {
    const staged = document.querySelector<HTMLElement>('.slide[data-deck]');
    if (isDeck()) {
      // Each sheet becomes a leaf once, on entering the stage (page-leaf.ts); the first entry is before the first turn.
      sheets().forEach(leafOf);
      if (staged) return;
      showSheet(reading as HTMLElement | null ?? sheets()[0]);
      parkSheets();
    } else if (staged) {
      turner.land();
      leaveDeck();
      staged.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  };
  follow();
  document.documentElement.setAttribute(STAGE_ATTRIBUTE, ''); // already set before first paint (preferences.ts)
  window.addEventListener('resize', follow, { signal });
  signal.addEventListener('abort', () => document.documentElement.removeAttribute(STAGE_ATTRIBUTE), { once: true });

  // Sample the fold for this screen while idle, so the first turn starts as fast as the rest.
  const warm = () => {
    const sheet = shownSheet();
    const shell = isDeck() && sheet && leafOf(sheet)?.shell;
    if (!shell) return;
    const { width, height } = shell.getBoundingClientRect();
    foldKeyframes(width, height);
  };
  if ('requestIdleCallback' in window) window.requestIdleCallback(warm); // elsewhere the first turn samples it (~4 ms)
}
