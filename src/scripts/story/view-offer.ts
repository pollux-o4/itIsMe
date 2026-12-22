import { CHOICES } from './choices';
import { canFullscreen, enterFullscreen } from './fullscreen';
import { reducedMotion } from './shared/media';
import { MEDIA } from '../../lib/sheet';

// View bar (SPEC 4.1): on every load the bottom edge offers sheets (with full screen) or scrolling, at once,
// since a reload ends full screen and a click is the only moment a browser grants it again.
// It closes by itself after SHOWN (paused while pointed at or focused, WCAG 2.2.1), and on closing it points to
// the settings button, so the reader knows where the same choice lives next time.
const SHOWN = 3000;

export function initializeViewOffer(signal: AbortSignal) {
  const offer = document.querySelector<HTMLElement>('[data-view-offer]');
  // A portrait screen always scrolls (sheet.ts), so there is no choice to offer; the settings keep it for later.
  if (!offer || !matchMedia(MEDIA.landscape).matches) return;
  const trigger = document.querySelector<HTMLElement>('.view-trigger');
  const local = new AbortController();
  signal.addEventListener('abort', () => local.abort());
  let closing = 0;
  local.signal.addEventListener('abort', () => clearTimeout(closing));

  const dismiss = () => {
    local.abort();
    offer.classList.remove('is-visible');
    setTimeout(() => { offer.hidden = true; }, reducedMotion().matches ? 0 : 400);
    // The bar hands over to the button that keeps the choice.
    trigger?.classList.remove('is-pointed');
    void trigger?.offsetWidth;
    trigger?.classList.add('is-pointed');
  };
  const countDown = () => { clearTimeout(closing); closing = window.setTimeout(dismiss, SHOWN); };
  const hold = () => clearTimeout(closing);

  offer.addEventListener('click', event => {
    const target = event.target as Element;
    const option = target.closest<HTMLElement>('[data-choice]');
    if (option) {
      CHOICES.view.choose(option.dataset.choice!);
      if (option.dataset.choice === 'sheet' && canFullscreen()) enterFullscreen();
    }
    if (option || target.closest('.view-offer-skip')) dismiss();
  }, { signal: local.signal });
  offer.addEventListener('pointerenter', hold, { signal: local.signal });
  offer.addEventListener('focusin', hold, { signal: local.signal });
  offer.addEventListener('pointerleave', () => { if (!offer.contains(document.activeElement)) countDown(); }, { signal: local.signal });
  offer.addEventListener('focusout', event => { if (!offer.contains(event.relatedTarget as Node)) countDown(); }, { signal: local.signal });
  trigger?.addEventListener('animationend', () => trigger.classList.remove('is-pointed'), { signal });

  offer.hidden = false;
  requestAnimationFrame(() => offer.classList.add('is-visible'));
  countDown();
}
