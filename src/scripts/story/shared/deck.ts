// Whether the story is showing a deck of 16:9 sheets that turn one at a time. slides.css sets --sheet-paged: 1 there,
// so the condition lives in the stylesheet once and every script asks it here.
export const isDeck = () => getComputedStyle(document.documentElement).getPropertyValue('--sheet-paged').trim() === '1';
