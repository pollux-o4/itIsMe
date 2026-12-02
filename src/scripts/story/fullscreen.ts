import { MEDIA } from '../../lib/sheet';
import { VIEW, storedChoice } from '../../lib/preferences';

// One owner for full screen (SPEC 4.1): entering it, and remembering it across visits.
// Browsers allow full screen only from a reader's gesture, so a remembered choice returns on the first click or key of the next visit.
const REMEMBERED = 'itisme:fullscreen';

const sheetsShown = () => (storedChoice(VIEW) ?? (matchMedia(MEDIA.sheet).matches ? 'sheet' : 'flow')) === 'sheet';
type Lockable = ScreenOrientation & { lock?(orientation: string): Promise<void> };

export const canFullscreen = () => Boolean(document.documentElement.requestFullscreen);

export function enterFullscreen() {
  // Sheets are landscape: a phone holding them turns to landscape where the browser allows it (Android).
  const landscape = sheetsShown();
  return document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    .then(() => landscape ? (screen.orientation as Lockable).lock?.('landscape') : undefined)
    .catch(() => {});
}

export function initializeFullscreenMemory(signal: AbortSignal) {
  if (!canFullscreen()) return;
  // Leaving or reloading the page also ends full screen; that is not the reader turning it off.
  let leaving = false;
  addEventListener('beforeunload', () => { leaving = true; }, { signal });
  document.addEventListener('fullscreenchange', () => {
    if (leaving) return;
    try { document.fullscreenElement ? localStorage.setItem(REMEMBERED, '1') : localStorage.removeItem(REMEMBERED); } catch { /* private mode */ }
  }, { signal });

  try { if (!localStorage.getItem(REMEMBERED)) return; } catch { return; }
  const again = new AbortController();
  signal.addEventListener('abort', () => again.abort());
  const resume = (event: Event) => {
    // Escape and modifier keys mean something else; they never bring full screen back.
    if (event instanceof KeyboardEvent && (event.key === 'Escape' || ['Shift', 'Control', 'Alt', 'Meta'].includes(event.key))) return;
    again.abort();
    if (!document.fullscreenElement) enterFullscreen();
  };
  document.addEventListener('pointerdown', resume, { signal: again.signal, capture: true });
  document.addEventListener('keydown', resume, { signal: again.signal, capture: true });
}
