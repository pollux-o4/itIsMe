// The reader's stored choices (view, theme): one definition read by the pre-paint restore in <head>,
// the settings menu, and the CSS that keys on <html data-*>.

export interface Preference<V extends string = string> {
  /** localStorage key; absent means the reader has not chosen. */
  storage: string;
  /** Attribute on <html> that CSS reads. */
  attribute: string;
  values: readonly V[];
  /** Without a choice: the value a media query picks, or none (the attribute stays off). */
  system?: { query: string; matches: V; otherwise: V };
}

export type View = 'sheet' | 'flow';
export type Theme = 'light' | 'dark';

export const VIEW: Preference<View> = { storage: 'itisme:view', attribute: 'data-view', values: ['sheet', 'flow'] };
export const THEME: Preference<Theme> = {
  storage: 'itisme:theme',
  attribute: 'data-theme',
  values: ['light', 'dark'],
  system: { query: '(prefers-color-scheme: dark)', matches: 'dark', otherwise: 'light' },
};
export const PREFERENCES = [VIEW, THEME] as const;

/** The stored choice, or null for none (also when storage is unavailable or holds a stale value). */
export function storedChoice<V extends string>(preference: Preference<V>): V | null {
  try {
    const value = localStorage.getItem(preference.storage);
    return preference.values.includes(value as V) ? value as V : null;
  } catch { return null; }
}

/** What <html> should carry: the choice, else the system value, else nothing. */
export function resolvedValue<V extends string>(preference: Preference<V>): V | null {
  const choice = storedChoice(preference);
  if (choice || !preference.system) return choice;
  return matchMedia(preference.system.query).matches ? preference.system.matches : preference.system.otherwise;
}

export function applyPreference(preference: Preference): void {
  const value = resolvedValue(preference);
  if (value) document.documentElement.setAttribute(preference.attribute, value);
  else document.documentElement.removeAttribute(preference.attribute);
}

/** Stores a choice (null forgets it) and applies it. */
export function choosePreference<V extends string>(preference: Preference<V>, value: V | null): void {
  try {
    if (value) localStorage.setItem(preference.storage, value);
    else localStorage.removeItem(preference.storage);
  } catch { /* private mode: the choice lasts this visit */ }
  if (value) document.documentElement.setAttribute(preference.attribute, value);
  else applyPreference(preference);
}

/** On <html> when script runs: a deck is staged (slides.css, deck.ts). Set before first paint, so a deck never shows
 *  its sheets in flow for a frame; without script the sheets simply follow one another. */
export const STAGE_ATTRIBUTE = 'data-stage';

/**
 * The <head> script that applies every preference before first paint. Built from the functions above, so the
 * restore and the menu cannot drift apart.
 */
export const restoreScript = () =>
  `(()=>{const storedChoice=${storedChoice.toString()};const resolvedValue=${resolvedValue.toString()};` +
  `const applyPreference=${applyPreference.toString()};${JSON.stringify(PREFERENCES)}.forEach(applyPreference);` +
  `document.documentElement.setAttribute(${JSON.stringify(STAGE_ATTRIBUTE)},'')})()`;
