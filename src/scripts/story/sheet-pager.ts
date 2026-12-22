import { foldKeyframes, leafOf, TURN_MS, turnLeaf } from './page-leaf';
import { isDeck, leaveDeck, presentSheet, sheetOf, sheets, SHOW, showSheet, shownSheet } from './shared/deck';
import { isScrollLocked } from './shared/scroll-lock';
import { STAGE_ATTRIBUTE } from '../../lib/preferences';

// Landscape sheets (ADR-0002) are a deck on a stage (deck.ts): every sheet sits fixed in one place and one is shown,
// so turning a page moves nothing but the page. One wheel gesture, key or swipe turns one page like paper. Forward,
// the shown page lifts as a leaf and folds away about its left edge (page-fold.ts), uncovering the next one already on
// stage beneath it; back, the previous page is lifted where it rests and folds back flat over the shown one.
// Motion is time-based; a new input finishes the running turn at once and starts the next, so no input is lost.
// Reduced motion turns instantly. A sheet never scrolls (slides.css); only a scrollable box inside one keeps a gesture.

const NEXT = new Set(['ArrowDown', 'PageDown', ' ', 'ArrowRight']);
const PREV = new Set(['ArrowUp', 'PageUp', 'ArrowLeft']);
const GESTURE_GAP = 180; // ms of wheel silence that ends one gesture (trackpad inertia keeps firing until then)
const SWIPE = 48; // px of vertical travel that makes a touch a swipe
/** On the sheet whose page is the turning leaf: drawn above the stage, so the leaf can fold over the shown sheet. */
const LIFTED = 'data-deck-leaf';

type Direction = 1 | -1;

export function initializeSheetPager(signal: AbortSignal) {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let running: { animation: Animation; done: () => void } | null = null;

  function turn(direction: Direction) {
    // A new input lands the running turn at once (synchronously, so this turn starts from the sheet it landed on).
    if (running) { const { animation, done } = running; animation.finish(); done(); }
    const from = shownSheet();
    if (!from) return;
    const all = sheets();
    const target = all[all.indexOf(from) + direction];
    if (!target) return;
    // Forward the shown page is lifted; back, the previous one, from where it rests on the stage (same place).
    const lifted = direction > 0 ? from : target;
    const leaf = motion.matches ? null : turnLeaf(lifted, direction);
    if (!leaf) { showSheet(target); return; }
    lifted.setAttribute(LIFTED, '');
    // Forward, the next sheet goes on stage beneath the leaf now; back, the shown sheet stays beneath until the old
    // page lies flat over it. The chrome follows what the reader sees: forward once the new page is half uncovered.
    if (direction > 0) showSheet(target, false);
    let half = 0;
    const { animation } = leaf;
    const start = () => {
      if (running?.animation !== animation) return;
      leaf.play();
      if (direction > 0) half = window.setTimeout(presentSheet, TURN_MS / 2);
    };
    requestAnimationFrame(() => requestAnimationFrame(start)); // the leaf is on screen, unmoved, before it moves
    animation.addEventListener('finish', leaf.finish);
    const done = () => {
      if (running?.animation !== animation) return;
      running = null;
      window.clearTimeout(half);
      if (direction > 0) presentSheet(); else showSheet(target);
      lifted.removeAttribute(LIFTED);
      leaf.rest();
    };
    running = { animation, done };
    animation.finished.then(done, done);
    animation.addEventListener('finish', done);
  }

  /** Should this input stay with the browser: a scrollable box inside the sheet with text left (sheets never scroll). */
  const native = (target: EventTarget | null, direction: Direction) => {
    for (let node = target as HTMLElement | null; node && node !== document.body; node = node.parentElement) {
      const { overflowY } = getComputedStyle(node);
      if (!/(auto|scroll)/.test(overflowY) || node.scrollHeight <= node.clientHeight) continue;
      const atEdge = direction > 0 ? node.scrollTop + node.clientHeight >= node.scrollHeight - 1 : node.scrollTop <= 0;
      if (!atEdge) return true;
    }
    return false;
  };
  const active = () => isDeck() && !isScrollLocked();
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

  // Any part of the page can ask for the sheet holding an element (deck.ts: SHOW).
  window.addEventListener(SHOW, event => {
    const sheet = isDeck() && event instanceof CustomEvent && event.detail instanceof Element ? sheetOf(event.detail) : null;
    if (sheet && sheet !== shownSheet()) { running?.done(); showSheet(sheet); }
  }, { signal });
  // Crossing between deck and flow on a resize keeps the reader's sheet (a view switch does the same, choices.ts).
  const follow = () => {
    // Each sheet becomes a leaf once, on entering the stage (page-leaf.ts); the first entry is before the first turn.
    if (isDeck()) sheets().forEach(leafOf);
    const staged = document.querySelector<HTMLElement>('.slide[data-deck]');
    if (isDeck() && !staged) showSheet(sheets().find(sheet => sheet.getBoundingClientRect().bottom > innerHeight / 3) ?? sheets()[0]);
    else if (!isDeck() && staged) { running?.done(); leaveDeck(); staged.scrollIntoView({ block: 'start', behavior: 'instant' }); }
  };
  follow();
  document.documentElement.setAttribute(STAGE_ATTRIBUTE, ''); // already set before first paint (preferences.ts)
  window.addEventListener('resize', follow, { signal });
  signal.addEventListener('abort', () => document.documentElement.removeAttribute(STAGE_ATTRIBUTE), { once: true });
  // Sample the fold for this screen while idle, so the first turn starts as fast as the rest.
  const warm = () => { const sheet = shownSheet(); const shell = sheet && leafOf(sheet)?.shell; if (!isDeck() || !shell) return; const { width, height } = shell.getBoundingClientRect(); foldKeyframes(width, height); };
  if ('requestIdleCallback' in window) window.requestIdleCallback(warm); // elsewhere the first turn samples it (~4 ms)
  signal.addEventListener('abort', () => running?.animation.finish(), { once: true });
}

