import { reducedMotion } from './shared/media';
import { isDeck, PRESENT, presentedSheet } from './shared/deck';

// Only chapter titles arrive; body copy is never hidden behind scroll. In a deck every sheet sits in the same place,
// so "in view" means on the sheet the reader is shown (deck.ts), not intersecting the screen.
export function initializeReveal(signal: AbortSignal) {
  const motion = reducedMotion();
  if (motion.matches || !('IntersectionObserver' in window)) return;
  const targets = document.querySelectorAll<HTMLElement>('[data-reveal]');
  const offStage = (target: Element) => isDeck() && target.closest('.slide') !== presentedSheet();
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting && offStage(entry.target)) entry.target.classList.add('is-waiting');
      else if (entry.isIntersecting) {
        if (entry.target.classList.contains('is-waiting')) entry.target.classList.add('is-arrived');
        observer.unobserve(entry.target);
      } else entry.target.classList.add('is-waiting');
    }
  }, { threshold: 0.25 });
  targets.forEach(target => observer.observe(target));
  // A sheet shown in a deck: its waiting titles arrive (the observer saw them long ago, on a hidden sheet).
  window.addEventListener(PRESENT, () => {
    presentedSheet()?.querySelectorAll('[data-reveal].is-waiting:not(.is-arrived)').forEach(target => {
      target.classList.add('is-arrived');
      observer.unobserve(target);
    });
  }, { signal });
  function restore() {
    observer.disconnect();
    targets.forEach((target) => target.classList.remove('is-waiting', 'is-arrived'));
  }
  motion.addEventListener('change', event => { if (event.matches) restore(); }, { signal });
  signal.addEventListener('abort', restore, { once: true });
}
