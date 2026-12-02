import { MEDIA } from '../../lib/sheet';
import { THEME, VIEW, choosePreference, storedChoice, type Preference } from '../../lib/preferences';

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

// The chapter being read stays in place across a view switch, since sheets and flow have different heights.
const keepPlace = (change: () => void) => {
  const reading = [...document.querySelectorAll<HTMLElement>('.slide, [data-chapter]')]
    .find(el => el.getBoundingClientRect().bottom > innerHeight / 3);
  change();
  reading?.scrollIntoView({ block: 'start', behavior: 'instant' });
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
