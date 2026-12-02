import { VIEW, type View } from './preferences.ts';

// The single definition of when the story is shown as 16:9 sheets (ADR-0002).
// Every other place (CSS media queries, image sizes, tests) derives from these numbers.

/** The fixed canvas one sheet is drawn on; print uses the same size. */
export const CANVAS = { width: 1600, height: 900 } as const;
/** Screen space a sheet never gets: the masthead above it and room for a scrollbar beside it. */
export const CHROME = { top: 72, side: 16 } as const;
/** No text on screen is smaller than this (SPEC 3.2). */
export const MIN_SCREEN_TEXT = 12;
/** The smallest text drawn on the canvas (slides.css: --t-micro and --t-small in sheets). */
export const MIN_CANVAS_TEXT = 15;
/** Narrower than this, a sheet is a portrait page that is mostly empty, so the story flows instead. */
export const MIN_ASPECT = { width: 4, height: 3 } as const;

/** The smallest canvas zoom at which the smallest canvas text still renders at the minimum size. */
export const MIN_SCALE = MIN_SCREEN_TEXT / MIN_CANVAS_TEXT;

/** The smallest viewport that shows the whole canvas at MIN_SCALE. */
// Rounded before ceil so float noise (12 / 15 * 1600 = 1280.0000000000002) cannot add a pixel.
const atLeast = (px: number) => Math.ceil(Number(px.toFixed(6)));
export const MIN_VIEWPORT = {
  width: atLeast(CANVAS.width * MIN_SCALE + CHROME.side),
  height: atLeast(CANVAS.height * MIN_SCALE + CHROME.top),
} as const;

/** Each condition a sheet needs; flow is any one of them failing. Bare conditions also fit an img `sizes` list. */
export const SHEET_CONDITIONS = [
  `(min-width: ${MIN_VIEWPORT.width}px)`,
  `(min-height: ${MIN_VIEWPORT.height}px)`,
  `(min-aspect-ratio: ${MIN_ASPECT.width}/${MIN_ASPECT.height})`,
] as const;
export const FLOW_CONDITIONS = [
  `(max-width: ${MIN_VIEWPORT.width - 1}px)`,
  `(max-height: ${MIN_VIEWPORT.height - 1}px)`,
  // A ratio just under 4/3 stands in for "less than", which media queries cannot say.
  `(max-aspect-ratio: ${MIN_ASPECT.width * 1000 - 1}/${MIN_ASPECT.height * 1000})`,
] as const;

/** Any landscape screen: a reader may choose sheets here even below MIN_VIEWPORT (ADR-0002). */
export const CHOOSABLE_CONDITIONS = [SHEET_CONDITIONS[2]] as const;
const NOT_CHOOSABLE_CONDITIONS = [FLOW_CONDITIONS[2]] as const;

const all = (conditions: readonly string[]) => `screen and ${conditions.join(' and ')}`;
const any = (conditions: readonly string[]) => conditions.map(condition => `screen and ${condition}`).join(', ');

/** The reader's choice, kept on <html data-view> (preferences.ts); absent means automatic. */

/** Selector gates on <html> for each choice; :where keeps the gated rules at their own specificity. */
const AUTO = `:not([${VIEW.attribute}])`;
const CHOSEN = (view: View) => `[${VIEW.attribute}="${view}"]`;

/**
 * When each named media condition holds, as (gate on <html>, media query) pairs:
 * sheets show when automatic and the screen is large enough, or when chosen and the screen can take them;
 * flow is everything else. The build clones every `@media (--sheet)` / `(--flow)` block once per pair.
 */
export const VARIANTS: Record<View, { gate: string; media: string }[]> = {
  sheet: [
    { gate: AUTO, media: all(SHEET_CONDITIONS) },
    { gate: CHOSEN('sheet'), media: all(CHOOSABLE_CONDITIONS) },
  ],
  flow: [
    { gate: AUTO, media: any(FLOW_CONDITIONS) },
    { gate: CHOSEN('flow'), media: 'screen' },
    { gate: CHOSEN('sheet'), media: any(NOT_CHOOSABLE_CONDITIONS) },
  ],
};

/** Media queries a script can test, for the automatic choice. */
export const MEDIA = {
  sheet: all(SHEET_CONDITIONS),
  flow: any(FLOW_CONDITIONS),
  choosable: all(CHOOSABLE_CONDITIONS),
} as const;
