// What an input means to a deck, with no DOM: every way of turning a page resolves here, so keys, wheel, touch and
// buttons cannot disagree. Towards the left or up is forward, as paper and scrolling both go.

export type Direction = 1 | -1;
/** One page either way, or an end of the deck. */
export type Move = Direction | 'first' | 'last';
export type Axis = 'x' | 'y';

const KEYS: Readonly<Record<string, Move>> = {
  ArrowDown: 1, PageDown: 1, ArrowRight: 1, ' ': 1,
  ArrowUp: -1, PageUp: -1, ArrowLeft: -1,
  Home: 'first', End: 'last',
};

export function moveOfKey(key: string, shift = false): Move | null {
  if (key === ' ' && shift) return -1;
  return Object.hasOwn(KEYS, key) ? KEYS[key] : null;
}

/** The axis and direction of a travel, or null when it goes nowhere; the longer side decides, a tie reads as vertical. */
export function travelOf(dx: number, dy: number): { axis: Axis; direction: Direction; length: number } | null {
  const axis: Axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
  const travel = axis === 'x' ? dx : dy;
  return travel ? { axis, direction: travel > 0 ? 1 : -1, length: Math.abs(travel) } : null;
}

const GESTURE_GAP = 180; // ms of wheel silence that ends one gesture (trackpad inertia keeps firing until then)

/** Whether each wheel event starts a gesture; inertia keeps extending the one it belongs to. */
export function createGestureGate(gap = GESTURE_GAP) {
  let end = -Infinity;
  return (time: number) => {
    const fresh = time > end;
    end = time + gap;
    return fresh;
  };
}
