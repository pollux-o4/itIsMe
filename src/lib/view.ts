// How the story is read, as 16:9 sheets or by scrolling (ADR-0002): one definition of the reader's stored choice for the
// pre-paint restore in <head>, the surfaces that offer it (view-choice.ts), and the CSS that keys on <html data-view>.

export type View = 'sheet' | 'flow';

/** `storage`: the localStorage key, absent until the reader chooses. `attribute`: what CSS reads on <html>. */
export const VIEW: { storage: string; attribute: string; values: readonly View[] } =
  { storage: 'itisme:view', attribute: 'data-view', values: ['sheet', 'flow'] };

/** The stored choice, or null for none (also when storage is unavailable or holds a stale value). */
export function storedView(view = VIEW): View | null {
  try {
    const value = localStorage.getItem(view.storage) as View;
    return view.values.includes(value) ? value : null;
  } catch { return null; }
}

/** Stores a choice and applies it. */
export function storeView(value: View): void {
  try { localStorage.setItem(VIEW.storage, value); } catch { /* private mode: the choice lasts this visit */ }
  document.documentElement.setAttribute(VIEW.attribute, value);
}

/** On <html> when script runs: a deck is staged (slides.css, deck.ts). Set before first paint, so a deck never shows
 *  its sheets in flow for a frame; without script the sheets simply follow one another. */
export const STAGE_ATTRIBUTE = 'data-stage';

/** The <head> script that applies the stored view before first paint. Built from storedView, so the two cannot drift apart. */
export const restoreScript = () =>
  `(()=>{const view=${JSON.stringify(VIEW)},root=document.documentElement,chosen=(${storedView.toString()})(view);` +
  `if(chosen)root.setAttribute(view.attribute,chosen);root.setAttribute(${JSON.stringify(STAGE_ATTRIBUTE)},'')})()`;
