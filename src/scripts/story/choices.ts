import { MEDIA } from '../../lib/sheet';
import { THEME, VIEW, choosePreference, storedChoice, type Preference } from '../../lib/preferences';
import { isDeck, leaveDeck, parkSheets, sheetOf, showSheet, shownSheet } from './shared/deck';

// Reading choices as strategies (SPEC 4.1): every surface that offers a choice (the settings menu, the view bar)
// goes through these, so what is pressed and what a choice does is defined once.

export interface ChoiceGroup {
  preference: Preference;
  /** The option shown as pressed. */
  pressed(): string;
  /** Applies an option; 'system' forgets the choice. */
  choose(option: string): void;
}

/** The view on screen: the reader's choice, else what the screen decides (ADR-0002). */
export const shownView = () => storedChoice(VIEW) ?? (matchMedia(MEDIA.sheet).matches ? 'sheet' : 'flow');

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

export const CHOICES: Record<string, ChoiceGroup> = {
  view: {
    preference: VIEW,
    pressed: shownView,
    choose: option => keepPlace(() => choosePreference(VIEW, option as 'sheet' | 'flow')),
  },
  theme: {
    preference: THEME,
    pressed: () => storedChoice(THEME) ?? 'system',
    choose: option => choosePreference(THEME, option === 'system' ? null : option as 'light' | 'dark'),
  },
};
