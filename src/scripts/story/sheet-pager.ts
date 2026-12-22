import { isDeck } from './shared/deck';
import { foldAt, foldEye, foldReach } from './shared/page-fold';
import { isScrollLocked } from './shared/scroll-lock';

// Landscape sheets (ADR-0002) are a deck: the page rests on exactly one sheet, and one wheel gesture, key or swipe
// turns one page like paper. Forward, the current page's corner curls over along a fold and the leaf lifts away about
// its left edge (page-fold.ts), uncovering the next one already in place; back, the previous page folds back over the
// current one and lies flat.
// Motion is time-based, never tied to the scroll position, so nothing drifts while it plays; a new input finishes the
// running turn at once and starts the next, so no input is lost. Reduced motion turns instantly.
// A sheet opened past one screen is read by ordinary scrolling and turns once its edge shows.

const NEXT = new Set(['ArrowDown', 'PageDown', ' ', 'ArrowRight']);
const PREV = new Set(['ArrowUp', 'PageUp', 'ArrowLeft']);
const TURN_MS = 620;
const GESTURE_GAP = 180; // ms of wheel silence that ends one gesture (trackpad inertia keeps firing until then)
const SWIPE = 48; // px of vertical travel that makes a touch a swipe
const EDGE = 2; // px of tolerance when reading where a sheet sits

type Direction = 1 | -1;

const FRAMES = 96; // samples of the fold over one turn: dense enough that the compositor's blend between them is exact
const smooth = (u: number) => u * u * (3 - 2 * u); // the leaf starts slowly as it lifts and settles as it lands

/** One turn as compositor keyframes: only transforms and opacity move, so every frame fits 120 fps. */
function foldKeyframes(width: number, height: number) {
  const frames = Array.from({ length: FRAMES + 1 }, (_, i) => foldAt(smooth(i / FRAMES), width, height));
  const at = (pick: (f: ReturnType<typeof foldAt>) => Keyframe) => frames.map(pick);
  return {
    leaf: at(f => ({ opacity: f.opacity })),
    lift: at(f => ({ transform: f.lift })),
    front: at(f => ({ transform: f.front })), frontUnclip: at(f => ({ transform: f.unclip })),
    back: at(f => ({ transform: f.back })), backUnclip: at(f => ({ transform: f.unclip })),
    verso: at(f => ({ transform: f.verso })),
    crease: at(f => ({ transform: f.crease, opacity: f.creaseOpacity })),
    cast: at(f => ({ transform: f.cast, opacity: f.castOpacity })),
    under: at(f => ({ transform: f.under, opacity: f.underOpacity })),
  };
}

export function initializeSheetPager(signal: AbortSignal) {
  const root = document.documentElement;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const masthead = () => document.querySelector<HTMLElement>('.masthead')?.offsetHeight ?? 0;
  const slides = () => [...document.querySelectorAll<HTMLElement>('.slide')];
  const restOf = (slide: HTMLElement) => window.scrollY + slide.getBoundingClientRect().top - masthead();
  const rest = (slide: HTMLElement) => window.scrollTo({ top: restOf(slide), behavior: 'instant' });

  /** The sheet the reader is on: the last one whose top has reached the masthead. */
  const current = () => {
    const line = masthead() + EDGE;
    const all = slides();
    return all.findLast(slide => slide.getBoundingClientRect().top <= line) ?? all[0];
  };

  /** A sheet opened past one screen still has text beyond the screen's edge in this direction. */
  const roomInside = (slide: HTMLElement, direction: Direction) => {
    const { top, bottom } = slide.getBoundingClientRect();
    return direction > 0 ? bottom > window.innerHeight + EDGE : top < masthead() - EDGE;
  };

  let running: { animation: Animation; done: () => void } | null = null;

  /** Lift a page off the deck into a leaf that can fold: the page in a box clipped along the fold, its back in
   *  another, and the shadows. The leaf sits in the page's own slide, so it keeps its chapter's paper and ink. */
  const lift = (shell: HTMLElement) => {
    const { top, left, width, height } = shell.getBoundingClientRect();
    const slide = shell.parentElement!;
    const part = (cls: string, ...kids: Element[]) => { const e = document.createElement('div'); e.className = cls; e.append(...kids); return e; };
    const crease = part('leaf-crease'), cast = part('leaf-cast'), under = part('leaf-under');
    const verso = part('leaf-verso', crease);
    const frontUnclip = part('leaf-unclip'), backUnclip = part('leaf-unclip', verso);
    const front = part('leaf-clip', frontUnclip), back = part('leaf-clip', backUnclip);
    const spine = part('leaf-lift', front, back);
    const leaf = part('leaf', part('leaf-shade', under), spine);
    const eye = foldEye(width, height);
    leaf.setAttribute('aria-hidden', 'true');
    leaf.style.cssText = `top:${top}px;left:${left}px;width:${width}px;height:${height}px;--leaf-w:${width}px;--leaf-h:${height}px;--leaf-reach:${foldReach(width, height)}px;perspective:${eye.distance}px;perspective-origin:${eye.x}px ${eye.y}px`;
    slide.append(leaf);
    frontUnclip.append(shell, cast);
    const parts = { leaf, lift: spine, front, frontUnclip, back, backUnclip, verso, crease, cast, under };
    return { leaf, parts, width, height, put: () => { slide.prepend(shell); leaf.remove(); } };
  };

  function turn(direction: Direction) {
    running?.animation.finish();
    const from = current();
    const all = slides();
    const target = all[all.indexOf(from) + direction];
    if (!target) return;
    const fromShell = from.querySelector<HTMLElement>(':scope > .shell');
    const toShell = target.querySelector<HTMLElement>(':scope > .shell');
    if (motion.matches || !fromShell || !toShell) { rest(target); return; }

    // Forward: lift the current page, put the next one in place beneath it, fold the lifted page away.
    // Back: lift the previous page over the current one and fold it back flat, then rest on it.
    let lifted: ReturnType<typeof lift>;
    if (direction > 0) { lifted = lift(fromShell); rest(target); }
    else {
      // Place the previous page where it will rest before lifting it, so it lifts from its own resting spot.
      const y = window.scrollY;
      rest(target);
      lifted = lift(toShell);
      window.scrollTo({ top: y, behavior: 'instant' });
    }
    const keys = foldKeyframes(lifted.width, lifted.height);
    const timing: KeyframeAnimationOptions = { duration: TURN_MS, easing: 'linear', direction: direction > 0 ? 'normal' : 'reverse' };
    const animations = (Object.keys(keys) as (keyof typeof keys)[]).map(name => lifted.parts[name].animate(keys[name], timing));
    const animation = animations[0];
    animation.addEventListener('finish', () => animations.forEach(a => a.finish()));
    const done = () => {
      if (running?.animation !== animation) return;
      running = null;
      lifted.put();
      if (direction < 0) rest(target);
    };
    running = { animation, done };
    animation.finished.then(done, done);
    animation.addEventListener('finish', done);
  }

  /** Should this input stay with the browser: a tall opened sheet with text left, or a scrollable box inside it. */
  const native = (target: EventTarget | null, direction: Direction) => {
    if (roomInside(current(), direction)) return true;
    for (let node = target as HTMLElement | null; node && node !== document.body; node = node.parentElement) {
      const { overflowY } = getComputedStyle(node);
      if (!/(auto|scroll)/.test(overflowY) || node.scrollHeight <= node.clientHeight) continue;
      const atEdge = direction > 0 ? node.scrollTop + node.clientHeight >= node.scrollHeight - 1 : node.scrollTop <= 0;
      if (!atEdge) return true;
    }
    return false;
  };
  const active = () => isDeck() && !isScrollLocked() && !root.classList.contains('is-anchor-scrolling');

  let gestureEnd = 0;
  window.addEventListener('wheel', event => {
    if (!active() || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY) || event.deltaY === 0) return;
    const direction: Direction = event.deltaY > 0 ? 1 : -1;
    if (native(event.target, direction)) return;
    event.preventDefault();
    const fresh = event.timeStamp > gestureEnd;
    gestureEnd = event.timeStamp + GESTURE_GAP; // inertia keeps extending the same gesture
    if (fresh) turn(direction);
  }, { passive: false, signal });

  window.addEventListener('keydown', event => {
    if (!active() || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target instanceof Element ? event.target : document.body;
    if (target.closest('input, textarea, select, [contenteditable], dialog')) return;
    if (event.key === ' ' && target.closest('button, summary, a')) return;
    const direction: Direction | 0 = (event.key === ' ' && event.shiftKey) || PREV.has(event.key) ? -1 : NEXT.has(event.key) ? 1 : 0;
    if (!direction || native(target, direction)) return;
    event.preventDefault();
    turn(direction);
  }, { signal });

  let touchY: number | null = null;
  window.addEventListener('touchstart', event => { touchY = event.touches.length === 1 ? event.touches[0].clientY : null; }, { passive: true, signal });
  window.addEventListener('touchmove', event => {
    if (touchY === null || !active()) return;
    const travel = touchY - event.touches[0].clientY;
    const direction: Direction = travel > 0 ? 1 : -1;
    if (native(event.target, direction)) return;
    event.preventDefault();
    if (Math.abs(travel) < SWIPE) return;
    touchY = null;
    turn(direction);
  }, { passive: false, signal });

  // Wherever the page ends up by other means it comes to rest on one sheet: the one holding focus after Tab, the
  // current one after a resize. A sheet opened past one screen is left where the reader scrolled it.
  const realign = (slide: HTMLElement | null) => {
    if (!slide || !active() || running || roomInside(slide, 1) || roomInside(slide, -1)) return;
    if (Math.abs(slide.getBoundingClientRect().top - masthead()) > EDGE) rest(slide);
  };
  document.addEventListener('focusin', event => {
    const slide = event.target instanceof Element ? event.target.closest<HTMLElement>('.slide') : null;
    requestAnimationFrame(() => realign(slide));
  }, { signal });
  window.addEventListener('resize', () => realign(current()), { signal });
  signal.addEventListener('abort', () => running?.animation.finish(), { once: true });
}
