import { foldAt, foldReach, type FoldFrame } from './page-fold';

// Every sheet on stage is a leaf that can fold (DECK--page-turn.feature, DECK-002): its page is clipped along the fold
// in place, its back sits in a box clipped along it, with three shadows, each animated by keyframes sampled from
// page-fold.ts. Only the clip, transforms and opacity move, so no frame lays out.
// All parts follow one clock, set once a frame (`oneClock`). Left to run by themselves the browser moves the back on the
// compositor and the clip on the main thread, a frame behind, and the old page shows as a strip beyond the fold.
// The leaf is built around a sheet once, when the deck first stages it, and never moved again: moving a page in the
// document would restart its CSS animations (a title would vanish and arrive again as the page lifts). Outside the
// stage the wrappers take no box (slides.css), so flow and print lay the page out as if they were not there.

export const TURN_MS = 620;
const FRAMES = 64; // samples per turn: the browser's blend between them drifts the spine by under 1px
const smooth = (u: number) => u * u * (3 - 2 * u); // the corner starts slowly as it peels and settles as it lands

type Part = 'leaf' | 'front' | 'back' | 'backUnclip' | 'verso' | 'crease' | 'cast' | 'under';
const PICK: Record<Part, (f: FoldFrame) => Keyframe> = {
  leaf: f => ({ opacity: f.opacity }),
  front: f => ({ clipPath: f.front }),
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
const built = new WeakMap<HTMLElement, { parts: Record<Part, HTMLElement>; shell: HTMLElement }>();

/** Builds the leaf around a sheet's page, once. */
export function leafOf(slide: HTMLElement) {
  let found = built.get(slide);
  if (found) return found;
  const shell = slide.querySelector<HTMLElement>(':scope > .shell');
  if (!shell) return null;
  const crease = div('leaf-crease'), cast = div('leaf-cast'), under = div('leaf-under');
  const verso = div('leaf-verso', crease);
  const frontUnclip = div('leaf-unclip'), backUnclip = div('leaf-unclip', verso);
  const front = div('leaf-clip', frontUnclip), back = div('leaf-clip', backUnclip);
  const leaf = div('leaf', div('leaf-shade', under), front, back);
  slide.prepend(leaf);
  frontUnclip.append(shell, cast);
  found = { parts: { leaf, front, back, backUnclip, verso, crease, cast, under }, shell };
  built.set(slide, found);
  return found;
}

/** One clock for animations that must be seen at the same moment: it moves them all in the same frame and leaves them
 *  paused, so none runs ahead on the compositor. */
function oneClock(animations: Animation[], duration: number) {
  let frame = 0;
  const stop = () => cancelAnimationFrame(frame);
  const run = () => {
    let start: number | undefined;
    const tick = (now: number) => {
      start ??= now;
      const time = now - start;
      if (time >= duration) return animations.forEach(a => a.finish());
      for (const a of animations) a.currentTime = time;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  };
  return { run, stop };
}

/** Folds a staged sheet's page away (1) or back flat (-1). Created paused: `play` once the frame that shows it is drawn. */
export function turnLeaf(slide: HTMLElement, direction: 1 | -1) {
  const found = leafOf(slide);
  if (!found) return null;
  const { parts, shell } = found;
  const { width, height } = shell.getBoundingClientRect(); // read before any write: turning never forces a layout
  parts.leaf.style.cssText = `--leaf-w:${width}px;--leaf-h:${height}px;--leaf-reach:${foldReach(width, height)}px`;
  parts.leaf.classList.add('is-turning');
  const keys = foldKeyframes(width, height);
  const timing: KeyframeAnimationOptions = { duration: TURN_MS, easing: 'linear', direction: direction > 0 ? 'normal' : 'reverse', fill: 'both' };
  const animations = (Object.keys(PICK) as Part[]).map(part => { const a = parts[part].animate(keys[part], timing); a.pause(); return a; });
  const clock = oneClock(animations, TURN_MS);
  return {
    animation: animations[0],
    play: clock.run,
    /** Back at rest: no transform left on any part, the back and shadows hidden again. */
    rest: () => { clock.stop(); animations.forEach(a => a.cancel()); parts.leaf.classList.remove('is-turning'); },
  };
}
