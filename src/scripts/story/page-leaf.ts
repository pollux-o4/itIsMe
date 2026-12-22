import { foldAt, foldReach, type FoldFrame } from './shared/page-fold';

// A page lifted off the deck as a leaf that folds (DECK--page-turn.feature, DECK-002): the page in a box clipped along the fold, its back in
// another, and three shadows, each animated by compositor keyframes sampled from page-fold.ts. Only transforms and
// opacity move, so no frame repaints or lays out. Callers pass the page's box, read before any DOM write, so lifting
// never forces a layout.

export const TURN_MS = 620;
const FRAMES = 64; // samples per turn: the compositor's blend between them drifts the spine by under 1px
const smooth = (u: number) => u * u * (3 - 2 * u); // the corner starts slowly as it peels and settles as it lands

type Part = 'leaf' | 'front' | 'frontUnclip' | 'back' | 'backUnclip' | 'verso' | 'crease' | 'cast' | 'under';
const PICK: Record<Part, (f: FoldFrame) => Keyframe> = {
  leaf: f => ({ opacity: f.opacity }),
  front: f => ({ transform: f.front }), frontUnclip: f => ({ transform: f.unclip }),
  back: f => ({ transform: f.back }), backUnclip: f => ({ transform: f.unclip }),
  verso: f => ({ transform: f.verso }),
  crease: f => ({ transform: f.crease, opacity: f.creaseOpacity }),
  cast: f => ({ transform: f.cast, opacity: f.castOpacity }),
  under: f => ({ transform: f.under, opacity: f.underOpacity }),
};

// Every sheet has the same size on one screen, so one turn's keyframes serve every turn until the window resizes.
let cache: { key: string; keys: Record<Part, Keyframe[]> } | null = null;
export function foldKeyframes(width: number, height: number) {
  const key = `${Math.round(width)}x${Math.round(height)}`;
  if (cache?.key !== key) {
    const frames = Array.from({ length: FRAMES + 1 }, (_, i) => foldAt(smooth(i / FRAMES), width, height));
    const keys = {} as Record<Part, Keyframe[]>;
    for (const part of Object.keys(PICK) as Part[]) keys[part] = frames.map(PICK[part]);
    cache = { key, keys };
  }
  return cache.keys;
}

const div = (cls: string, ...kids: Element[]) => { const e = document.createElement('div'); e.className = cls; e.append(...kids); return e; };

/** Fold `shell` (at `box` on screen) away (1) or back flat (-1). The leaf sits in the page's own slide, so it keeps its
 *  chapter's paper and ink; `put` returns the page to the deck. */
export function turnLeaf(shell: HTMLElement, box: DOMRect, direction: 1 | -1) {
  // Whole pixels, where layout painted the page: a fractional origin re-samples every glyph and edge by a fraction of a
  // pixel, and the page visibly jolts as it is lifted and as it lands.
  const top = Math.round(box.top), left = Math.round(box.left), { width, height } = box;
  const slide = shell.parentElement!;
  const crease = div('leaf-crease'), cast = div('leaf-cast'), under = div('leaf-under');
  const verso = div('leaf-verso', crease);
  const frontUnclip = div('leaf-unclip'), backUnclip = div('leaf-unclip', verso);
  const front = div('leaf-clip', frontUnclip), back = div('leaf-clip', backUnclip);
  const leaf = div('leaf', div('leaf-shade', under), front, back);
  leaf.setAttribute('aria-hidden', 'true');
  leaf.style.cssText = `top:${top}px;left:${left}px;width:${width}px;height:${height}px;--leaf-w:${width}px;--leaf-h:${height}px;`
    + `--leaf-reach:${foldReach(width, height)}px`;
  frontUnclip.append(shell, cast);
  slide.append(leaf);

  const parts: Record<Part, HTMLElement> = { leaf, front, frontUnclip, back, backUnclip, verso, crease, cast, under };
  const keys = foldKeyframes(width, height);
  const timing: KeyframeAnimationOptions = { duration: TURN_MS, easing: 'linear', direction: direction > 0 ? 'normal' : 'reverse' };
  // Created paused: the leaf first shows exactly the page it replaces, and starts moving only once drawn (play).
  const animations = (Object.keys(PICK) as Part[]).map(part => { const a = parts[part].animate(keys[part], timing); a.pause(); return a; });
  return {
    animation: animations[0],
    play: () => animations.forEach(a => a.play()),
    finish: () => animations.forEach(a => a.finish()),
    put: () => { slide.prepend(shell); leaf.remove(); },
  };
}
