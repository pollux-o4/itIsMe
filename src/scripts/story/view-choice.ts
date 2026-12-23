import { MEDIA } from '../../lib/sheet';
import { storedView, storeView, type View } from '../../lib/view';
import { isDeck, leaveDeck, parkSheets, sheetOf, showSheet, shownSheet } from './shared/deck';

// The reader's view (SPEC 4.1): every surface that offers it (the settings menu, the view bar) goes through these, so
// what is pressed and what a choice does is defined once.

/** The view on screen: the reader's choice, else what the screen decides (ADR-0002). */
export const shownView = (): View => storedView() ?? (matchMedia(MEDIA.sheet).matches ? 'sheet' : 'flow');

// The sheet or chapter being read stays in view across a view switch: a deck shows one sheet on stage (deck.ts), flow
// scrolls to it.
const keepPlace = (change: () => void) => {
  const reading = isDeck() ? shownSheet() : [...document.querySelectorAll<HTMLElement>('.slide, [data-chapter]')]
    .find(el => el.getBoundingClientRect().bottom > innerHeight / 3);
  change();
  if (isDeck()) {
    const sheet = reading && sheetOf(reading);
    if (sheet) { showSheet(sheet); parkSheets(); }
    window.scrollTo({ top: 0, behavior: 'instant' });
  } else {
    leaveDeck();
    reading?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
};

/** The view an option stands for: `data-choice` on the buttons of either surface. */
export const viewOf = (option: HTMLElement) => option.dataset.choice as View;

export const chooseView = (view: View) => keepPlace(() => storeView(view));
