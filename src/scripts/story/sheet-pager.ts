import { foldKeyframes, TURN_MS, turnLeaf } from './page-leaf';
import { PRESENT, TURNING } from './shared/deck';
import { isDeck } from './shared/deck';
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

  /** A sheet opened past one screen (it scrolls inside itself, slides.css) still has text in this direction. */
  const roomInside = (slide: HTMLElement, direction: Direction) =>
    direction > 0 ? slide.scrollTop + slide.clientHeight < slide.scrollHeight - EDGE : slide.scrollTop > EDGE;

  let running: { animation: Animation; done: () => void } | null = null;

  function turn(direction: Direction) {
    // A new input lands the running turn at once (synchronously, so this turn starts from the sheet it landed on).
    if (running) { const { animation, done } = running; animation.finish(); done(); }
    // Every read before any write, so starting a turn never forces a layout (one 120 fps frame is 8 ms).
    const from = current();
    const all = slides();
    const target = all[all.indexOf(from) + direction];
    if (!target) return;
    const shell = (direction > 0 ? from : target).querySelector<HTMLElement>(':scope > .shell');
    const y = window.scrollY;
    const targetTop = restOf(target);
    if (motion.matches || !shell) { window.scrollTo({ top: targetTop, behavior: 'instant' }); return; }
    const box = shell.getBoundingClientRect();

    // Forward: the current page lifts and folds away, uncovering the next one put in place beneath it.
    // Back: the previous page is lifted where it will rest, folds back flat over the current one, then the deck rests on it.
    const placed = direction > 0 ? box : new DOMRect(box.x, box.y - (targetTop - y), box.width, box.height);
    // Lift first and move nothing: the leaf shows exactly the page it replaces. Only once it has been drawn does the
    // deck switch to the next sheet beneath it and the fold start, so the next page never flashes before the turn.
    const leaf = turnLeaf(shell, placed, direction);
    // The chrome (masthead tone, current chapter) follows the page the reader sees, not the scroll position the deck
    // jumped to: forward, once the new page is half uncovered; back, once the old page lies flat.
    root.classList.add(TURNING);
    const present = () => { if (!root.classList.contains(TURNING)) return; root.classList.remove(TURNING); window.dispatchEvent(new Event(PRESENT)); };
    let half = 0;
    const { animation } = leaf;
    const start = () => {
      if (running?.animation !== animation) return;
      if (direction > 0) window.scrollTo({ top: targetTop, behavior: 'instant' });
      leaf.play();
      if (direction > 0) half = window.setTimeout(present, TURN_MS / 2);
    };
    requestAnimationFrame(() => requestAnimationFrame(start)); // the second frame begins after the leaf was presented
    animation.addEventListener('finish', leaf.finish);
    const done = () => {
      if (running?.animation !== animation) return;
      running = null;
      window.clearTimeout(half);
      leaf.put();
      window.scrollTo({ top: targetTop, behavior: 'instant' });
      present();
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
    if (!direction) return;
    const sheet = current();
    // Keys read on through an opened sheet first: the document itself does not scroll by hand in the deck.
    if (roomInside(sheet, direction)) { event.preventDefault(); sheet.scrollBy({ top: direction * sheet.clientHeight * 0.85, behavior: motion.matches ? 'instant' : 'smooth' }); return; }
    if (native(target, direction)) return;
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
  // current one after a resize.
  const realign = (slide: HTMLElement | null) => {
    if (!slide || !active() || running) return;
    if (Math.abs(slide.getBoundingClientRect().top - masthead()) > EDGE) rest(slide);
  };
  document.addEventListener('focusin', event => {
    const slide = event.target instanceof Element ? event.target.closest<HTMLElement>('.slide') : null;
    requestAnimationFrame(() => realign(slide));
  }, { signal });
  window.addEventListener('resize', () => realign(current()), { signal });
  // Sample the fold for this screen while idle, so the first turn starts as fast as the rest.
  const warm = () => { const shell = current()?.querySelector<HTMLElement>(':scope > .shell'); if (!isDeck() || !shell) return; const { width, height } = shell.getBoundingClientRect(); foldKeyframes(width, height); };
  if ('requestIdleCallback' in window) window.requestIdleCallback(warm); // elsewhere the first turn samples it (~4 ms)
  signal.addEventListener('abort', () => running?.animation.finish(), { once: true });
}
