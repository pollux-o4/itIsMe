import { createChapterMap } from './chapter-map';

/**
 * How far the reader has moved, measured on what they see and not on scrollY: laying out a sheet above, or a pinned
 * anchor, changes the scroll position while the page on screen stays still, and that is not reading.
 * Each call returns the px the sheet last on the reading line has travelled since (down is positive).
 */
export function createReaderMotion(sheets: HTMLElement[], readingEdge: () => number) {
  const map = createChapterMap(sheets);
  let seen: { sheet: HTMLElement; top: number } | null = null;
  const watch = () => {
    const sheet = map.locate(window.scrollY, readingEdge()).active;
    seen = sheet ? { sheet, top: sheet.getBoundingClientRect().top } : null;
  };
  return {
    /** Starts watching, unless a sheet already is: the first move needs a place to have moved from. */
    start() { if (!seen) watch(); },
    /** Sheets changed size: their places are measured again; the one being watched is still the same sheet. */
    invalidate: map.invalidate,
    /** Counts from here. */
    reset() { seen = null; },
    step() {
      const moved = seen ? seen.top - seen.sheet.getBoundingClientRect().top : 0;
      watch();
      return moved;
    },
  };
}
