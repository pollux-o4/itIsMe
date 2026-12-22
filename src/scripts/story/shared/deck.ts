// Whether the story is showing a deck of 16:9 sheets that turn one at a time. slides.css sets --sheet-paged: 1 there,
// so the condition lives in the stylesheet once and every script asks it here.
export const isDeck = () => getComputedStyle(document.documentElement).getPropertyValue('--sheet-paged').trim() === '1';

/** On <html> while a page turns: the scroll position already names the next sheet, but the reader still sees the old one. */
export const TURNING = 'is-page-turning';
/** Fired on window when the turning page has shown the reader its new sheet. */
export const PRESENT = 'deck:present';
/** On <html> for the few frames the chrome takes on the presented sheet's tone: the swap is instant, never a fade
 *  through a grey, half-transparent masthead (slides.css). */
export const RETONING = 'is-retoning';
