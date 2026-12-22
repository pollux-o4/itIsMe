// Whether the story is showing a deck of 16:9 sheets that turn one at a time. slides.css sets --sheet-paged: 1 there,
// so the condition lives in the stylesheet once and every script asks it here.
export const isDeck = () => getComputedStyle(document.documentElement).getPropertyValue('--sheet-paged').trim() === '1';

// A deck is a stage, not a scroll (ADR-0002): every sheet is fixed in one place under the masthead and the deck shows
// exactly one, named here. Nothing scrolls, so nothing can drift, re-anchor or jump; the chrome, anchors and the pager
// all read and change this one value.

/** Fired on window when the reader is shown a sheet; the chrome takes its chapter and tone from it. */
export const PRESENT = 'deck:present';
/** Dispatch on window with an element as detail to put the sheet holding it on stage. */
export const SHOW = 'deck:show';
/** Attribute on the one sheet on stage. */
export const SHOWN = 'data-deck';

export const sheets = () => [...document.querySelectorAll<HTMLElement>('.slide')];

let shown: HTMLElement | null = null;
let presented: HTMLElement | null = null;

/** The sheet on stage; before any choice, the first one. */
export const shownSheet = () => (shown?.isConnected ? shown : sheets()[0] ?? null);
/** The sheet the chrome speaks for: the one on stage once the reader sees it (mid-turn it may still be the old page). */
export const presentedSheet = () => (presented?.isConnected ? presented : shownSheet());

/** On <html> for the frames the chrome takes on the shown sheet's tone: the swap is instant, never a fade through a
 *  grey, half-transparent masthead (slides.css). */
const RETONING = 'is-retoning';

/** Tells the chrome which sheet the reader now sees. A turn calls it once the new page is in view. */
export function presentSheet() {
  const root = document.documentElement;
  presented = shown;
  root.classList.add(RETONING);
  window.dispatchEvent(new Event(PRESENT));
  // navigation.ts applies the tone on the next frame; transitions stay off until that frame has been painted.
  requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove(RETONING))));
}

/** Puts a sheet on stage (beneath a turning leaf, if any); with present, also tells the chrome at once. */
export function showSheet(sheet: HTMLElement, present = true) {
  if (shown && shown !== sheet) shown.removeAttribute(SHOWN);
  presented ??= shown;
  shown = sheet;
  sheet.setAttribute(SHOWN, '');
  if (present) presentSheet();
}

/** The sheet holding an element (a chapter anchor lands on the chapter's first sheet). */
export const sheetOf = (element: Element) =>
  element.closest<HTMLElement>('.slide') ?? element.querySelector<HTMLElement>('.slide');

/** Takes the deck off stage (the story flows again); the caller keeps the reader at the sheet it showed. */
export function leaveDeck() {
  shown?.removeAttribute(SHOWN);
  shown = presented = null;
}
