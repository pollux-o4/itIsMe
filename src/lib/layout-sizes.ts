import { CANVAS, CHROME, SHEET_CONDITIONS } from './sheet.ts';

// `sizes` cannot read CSS variables, so the layout tokens it needs are mirrored here once.
// Keep in step with --gutter, --gap and --shell-max in styles/story/tokens.css.
export const GUTTER = 'clamp(16px, 4vw, 56px)';
export const GAP = 'clamp(12px, 1.8vw, 28px)';
export const FRAME_PAD = 'clamp(24px, min(3vw, 4.8svh), 48px)';
/** Content width of `.shell`. */
export const SHELL = `(min(100vw, 1240px) - 2 * ${GUTTER})`;
/** Width of `span` columns in a grid of `columns` separated by GAP. */
export const columns = (span: number, of: number, width = SHELL) =>
  `((${width} * ${span} - ${of - span} * ${GAP}) / ${of})`;

/**
 * Text inside an evidence picture is read after the text beside it, so its largest text renders at most `max` px,
 * unless that would push its smallest under `min`, where legibility wins. In flow the picture follows body copy; on a
 * 16:9 sheet it is the one proof on the page, so it may grow until its text would outrank the claim's 26px headline.
 */
const PICTURE_TEXT = { flow: { max: 15, min: 10.5 }, sheet: { max: 24, min: 10.5 } } as const;
export interface PictureText { width: number; textMax?: number; textMin?: number }
/** The widest a picture may be drawn, in px. Unmeasured slide exports count as 25px text; a sheet never upscales. */
export const pictureCap = ({ width, textMax = 25, textMin = 1000 }: PictureText, view: keyof typeof PICTURE_TEXT) => {
  const { max, min } = PICTURE_TEXT[view];
  const cap = width * Math.max(max / textMax, min / textMin);
  return view === 'sheet' ? Math.min(width, cap) : cap;
};
/** Canvas px of a sheet as screen px at the scale the sheet is shown (slides.css: --sheet-fit), for `sizes`. */
export const onSheet = (px: number) =>
  `min(calc((100vw - ${CHROME.side}px) * ${(px / CANVAS.width).toFixed(4)}), calc((100svh - ${CHROME.top}px) * ${(px / CANVAS.height).toFixed(4)}))`;
export const WHEN_SHEET = SHEET_CONDITIONS.join(' and ');
