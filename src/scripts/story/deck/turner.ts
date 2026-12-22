import { TURN_MS, turnLeaf } from './page-leaf';
import type { Move } from './intent';
import { presentSheet, sheets, showSheet, shownSheet } from '../shared/deck';
import { reducedMotion } from '../shared/media';

// Turns the page like paper. Forward, the shown page lifts as a leaf and folds away about its left edge (page-fold.ts),
// uncovering the next one already on stage beneath it; back, the previous page is lifted where it rests and folds back
// flat over the shown one. Motion is time-based; a new move finishes the running turn at once and starts the next, so no
// input is lost. Reduced motion turns instantly.

/** On the sheet whose page is the turning leaf: drawn above the stage, so the leaf can fold over the shown sheet. */
const LIFTED = 'data-deck-leaf';

export function createTurner(signal: AbortSignal) {
  const motion = reducedMotion();
  let running: { animation: Animation; done: () => void } | null = null;

  /** Lands the running turn now, synchronously, so whatever comes next starts from the sheet it landed on. */
  function land() {
    if (!running) return;
    const { animation, done } = running;
    animation.finish();
    done();
  }

  function turn(direction: 1 | -1) {
    const from = shownSheet();
    const target = from && sheets()[sheets().indexOf(from) + direction];
    if (!target) return;
    // Forward the shown page is lifted; back, the previous one, from where it rests on the stage (same place).
    const lifted = direction > 0 ? from : target;
    const leaf = motion.matches ? null : turnLeaf(lifted, direction);
    if (!leaf) return showSheet(target);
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

  signal.addEventListener('abort', land, { once: true });
  return {
    land,
    /** One page either way, or straight to an end of the deck: like a contents jump, that shows no page between. */
    go(move: Move) {
      land();
      if (typeof move === 'number') return turn(move);
      const sheet = sheets().at(move === 'first' ? 0 : -1);
      if (sheet && sheet !== shownSheet()) showSheet(sheet);
    },
  };
}
