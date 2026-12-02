import { VIEW, choosePreference, storedChoice } from '../../lib/preferences';
import { canFullscreen, enterFullscreen } from './fullscreen';
import { closeIcon } from './shared/icons';
import { reducedMotion } from './shared/media';

// First-visit onboarding (SPEC 4.1): a bar at the bottom asks once how to read, sheets or scrolling.
// Sheets come with full screen where the device allows it, since a click is the only moment a browser grants it.
const SEEN = 'itisme:view-offer';
const DELAY = 1800; // ms after load, once the opening has settled
const SHOWN = 3000; // ms on screen before it closes by itself; paused while the pointer or focus is on it (WCAG 2.2.1)

export function initializeViewOffer(signal: AbortSignal) {
  try { if (localStorage.getItem(SEEN) || storedChoice(VIEW)) return; } catch { return; }

  const offer = document.createElement('div');
  offer.className = 'view-offer';
  offer.setAttribute('role', 'group');
  offer.setAttribute('aria-label', '보기 방식');
  const fullscreen = canFullscreen() ? '<small>전체화면</small>' : '';
  offer.innerHTML = `<p>어떻게 보시겠어요?</p><button type="button" class="view-offer-sheet">PPT 비율로 보기${fullscreen}</button><button type="button" class="view-offer-flow">세로 스크롤로 보기</button><button type="button" class="overlay-icon-button view-offer-skip" aria-label="닫기">${closeIcon(14)}</button>`;

  const dismiss = () => {
    try { localStorage.setItem(SEEN, '1'); } catch { /* private mode: the offer may return next visit */ }
    offer.classList.remove('is-visible');
    setTimeout(() => offer.remove(), reducedMotion().matches ? 0 : 400);
  };
  offer.querySelector('.view-offer-sheet')!.addEventListener('click', () => {
    choosePreference(VIEW, 'sheet');
    if (canFullscreen()) enterFullscreen();
    dismiss();
  }, { signal });
  offer.querySelector('.view-offer-flow')!.addEventListener('click', () => { choosePreference(VIEW, 'flow'); dismiss(); }, { signal });
  offer.querySelector('.view-offer-skip')!.addEventListener('click', dismiss, { signal });

  // Closing by itself counts as seen: the view button keeps the same choice for later.
  let closing = 0;
  const countDown = () => { clearTimeout(closing); closing = window.setTimeout(dismiss, SHOWN); };
  const hold = () => clearTimeout(closing);
  offer.addEventListener('pointerenter', hold, { signal });
  offer.addEventListener('focusin', hold, { signal });
  offer.addEventListener('pointerleave', () => { if (!offer.contains(document.activeElement)) countDown(); }, { signal });
  offer.addEventListener('focusout', event => { if (!offer.contains(event.relatedTarget as Node)) countDown(); }, { signal });

  const timer = setTimeout(() => {
    document.body.append(offer);
    requestAnimationFrame(() => offer.classList.add('is-visible'));
    countDown();
  }, DELAY);
  signal.addEventListener('abort', () => { clearTimeout(timer); clearTimeout(closing); offer.remove(); });
}
