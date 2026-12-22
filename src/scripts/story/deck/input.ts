import { createGestureGate, moveOfKey, travelOf, type Axis, type Move } from './intent';
import { isDeck } from '../shared/deck';
import { isScrollLocked } from '../shared/scroll-lock';

const SWIPE = 48; // px of travel that makes a touch a swipe

/** Should this input stay with the browser: a scrollable box under it with room left that way (sheets never scroll). */
function staysNative(target: EventTarget | null, axis: Axis, forward: boolean) {
  for (let node = target instanceof Element ? target : null; node && node !== document.body; node = node.parentElement) {
    const [size, room, at] = axis === 'y'
      ? [node.scrollHeight, node.clientHeight, node.scrollTop]
      : [node.scrollWidth, node.clientWidth, node.scrollLeft];
    if (size <= room || (forward ? at + room >= size - 1 : at <= 0)) continue;
    const style = getComputedStyle(node);
    if (/auto|scroll/.test(axis === 'y' ? style.overflowY : style.overflowX)) return true;
  }
  return false;
}

/** One key, wheel gesture or swipe is one move; everything the deck does not use stays with the browser. */
export function listenForTurns(go: (move: Move) => void, signal: AbortSignal) {
  const active = () => isDeck() && !isScrollLocked();

  const fresh = createGestureGate();
  window.addEventListener('wheel', event => {
    if (event.ctrlKey || !active()) return;
    const travel = travelOf(event.deltaX, event.deltaY);
    if (!travel || staysNative(event.target, travel.axis, travel.direction > 0)) return;
    event.preventDefault();
    if (fresh(event.timeStamp)) go(travel.direction);
  }, { passive: false, signal });

  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const move = moveOfKey(event.key, event.shiftKey);
    if (!move || !active()) return;
    const target = event.target instanceof Element ? event.target : document.body;
    if (target.closest('input, textarea, select, [contenteditable], dialog')) return;
    if (event.key === ' ' && target.closest('button, summary, a')) return;
    const axis: Axis = event.key === 'ArrowLeft' || event.key === 'ArrowRight' ? 'x' : 'y';
    if (staysNative(target, axis, move === 1 || move === 'last')) return;
    event.preventDefault();
    go(move);
  }, { signal });

  let from: { x: number; y: number } | null = null;
  window.addEventListener('touchstart', event => {
    const [touch] = event.touches;
    from = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
  }, { passive: true, signal });
  window.addEventListener('touchmove', event => {
    if (!from || !active()) return;
    const [touch] = event.touches;
    const travel = travelOf(from.x - touch.clientX, from.y - touch.clientY);
    if (!travel || staysNative(event.target, travel.axis, travel.direction > 0)) return;
    event.preventDefault();
    if (travel.length < SWIPE) return;
    from = null; // the rest of this touch belongs to the page it turned
    go(travel.direction);
  }, { passive: false, signal });
}
