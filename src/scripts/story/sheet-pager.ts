import { isDeck } from './shared/deck';
import { isScrollLocked } from './shared/scroll-lock';

// Landscape sheets (ADR-0002) are a deck: the page rests on exactly one sheet, and one wheel gesture, key or swipe
// turns one page like paper. Forward, the current page lifts off the deck and swings away about its left edge,
// uncovering the next one already in place; back, the previous page swings in over the current one and lies flat.
// Motion is time-based, never tied to the scroll position, so nothing drifts while it plays; a new input finishes the
// running turn at once and starts the next, so no input is lost. Reduced motion turns instantly.
// A sheet opened past one screen is read by ordinary scrolling and turns once its edge shows.

const NEXT = new Set(['ArrowDown', 'PageDown', ' ', 'ArrowRight']);
const PREV = new Set(['ArrowUp', 'PageUp', 'ArrowLeft']);
const TURN_MS = 620;
const EASE = 'cubic-bezier(0.45, 0, 0.2, 1)'; // a page starts slowly as it lifts, then falls flat
const GESTURE_GAP = 180; // ms of wheel silence that ends one gesture (trackpad inertia keeps firing until then)
const SWIPE = 48; // px of vertical travel that makes a touch a swipe
const EDGE = 2; // px of tolerance when reading where a sheet sits

type Direction = 1 | -1;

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

  const lift = (shell: HTMLElement) => {
    const { top, left } = shell.getBoundingClientRect();
    const zoom = Number(getComputedStyle(shell).zoom) || 1; // a zoomed element's own offsets are in zoomed units
    shell.classList.add('is-turning');
    shell.style.top = `${top / zoom}px`;
    shell.style.left = `${left / zoom}px`;
  };
  const settle = (shell: HTMLElement) => {
    shell.classList.remove('is-turning');
    shell.style.removeProperty('top');
    shell.style.removeProperty('left');
  };

  // Compositor-only: the page's transform and its shade layer's opacity (slides.css), so every frame fits 120 fps.
  const PAGE_FLAT = { transform: 'perspective(8000px) rotateY(0deg)' };
  const PAGE_AWAY = { transform: 'perspective(8000px) rotateY(-90deg)' };
  const SHADE = [{ opacity: 0 }, { opacity: 1 }];

  function turn(direction: Direction) {
    running?.animation.finish();
    const from = current();
    const all = slides();
    const target = all[all.indexOf(from) + direction];
    if (!target) return;
    const fromShell = from.querySelector<HTMLElement>(':scope > .shell');
    const toShell = target.querySelector<HTMLElement>(':scope > .shell');
    if (motion.matches || !fromShell || !toShell) { rest(target); return; }

    // Forward: lift the current page, put the next one in place beneath it, swing the lifted page away.
    // Back: lift the previous page over the current one, swing it in, then rest on it.
    const page = direction > 0 ? fromShell : toShell;
    if (direction > 0) { lift(page); rest(target); }
    else {
      // Place the previous page where it will rest before lifting it, so it lifts from its own resting spot.
      const y = window.scrollY;
      rest(target);
      lift(page);
      window.scrollTo({ top: y, behavior: 'instant' });
    }
    const frames = direction > 0 ? [PAGE_FLAT, PAGE_AWAY] : [PAGE_AWAY, PAGE_FLAT];
    const timing = { duration: TURN_MS, easing: EASE };
    const shade = page.animate(direction > 0 ? SHADE : [...SHADE].reverse(), { ...timing, pseudoElement: '::after' });
    const animation = page.animate(frames, timing);
    animation.addEventListener('finish', () => shade.finish());
    const done = () => {
      if (running?.animation !== animation) return;
      running = null;
      if (direction < 0) rest(target);
      settle(page);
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
