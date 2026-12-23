import { MEDIA } from '../../lib/sheet';
import { chooseView, shownView, viewOf } from './view-choice';
import { canFullscreen, enterFullscreen } from './fullscreen';

// The masthead's one reading-settings button (SPEC 4.1): view (ADR-0002) and full screen, in a panel
// it grows into. What a choice does is defined in view-choice.ts; the menu only routes events and renders.

export function initializeViewMenu(signal: AbortSignal) {
  const menu = document.querySelector<HTMLElement>('[data-view-menu]');
  if (!menu) return;
  const trigger = menu.querySelector<HTMLButtonElement>('.view-trigger')!;
  const fullscreen = menu.querySelector<HTMLButtonElement>('[data-fullscreen-toggle]')!;
  const automatic = matchMedia(MEDIA.sheet);
  const landscape = matchMedia(MEDIA.landscape);
  const sheetNote = menu.querySelector<HTMLElement>('[data-choice="sheet"] small')!;
  const usualNote = sheetNote.textContent;

  const options = [...menu.querySelectorAll<HTMLElement>('[data-choice]')];

  const render = () => {
    const shown = shownView();
    for (const option of options) option.setAttribute('aria-pressed', String(viewOf(option) === shown));
    // Chosen on an upright screen, sheets wait for a landscape one (sheet.ts); the option says so.
    const waiting = shown === 'sheet' && !landscape.matches;
    sheetNote.textContent = waiting ? '가로에서 보여요' : usualNote;
    fullscreen.hidden = !canFullscreen();
    // Server markup keeps the menu hidden: without this script it could not work.
    menu.hidden = false;
    const on = Boolean(document.fullscreenElement);
    fullscreen.setAttribute('aria-pressed', String(on));
    fullscreen.querySelector('span')!.textContent = on ? '전체화면 끝내기' : '전체화면';
  };

  // Focus returns to the button; a keyboard close shows the ring, a pointer choice does not (focusVisible hint).
  const setOpen = (open: boolean, returnFocus: 'keyboard' | 'pointer' | false = false) => {
    menu.classList.toggle('is-open', open);
    trigger.setAttribute('aria-expanded', String(open));
    trigger.setAttribute('aria-label', open ? '보기 설정 닫기' : '보기 설정');
    if (!open && returnFocus) trigger.focus({ focusVisible: returnFocus === 'keyboard' } as FocusOptions);
  };
  const pointerOrKey = (event: MouseEvent) => event.detail === 0 ? 'keyboard' : 'pointer';

  // Rendered on opening too: the first-visit offer may have chosen a view since.
  trigger.addEventListener('click', () => { render(); setOpen(!menu.classList.contains('is-open')); }, { signal });
  // A choice is one decision: the panel closes on it, the way a menu does, unless the choice has to wait: then it stays to say why.
  menu.addEventListener('click', event => {
    const option = (event.target as Element).closest<HTMLElement>('[data-choice]');
    if (!option) return;
    chooseView(viewOf(option));
    render();
    if (viewOf(option) === 'sheet' && !landscape.matches) return;
    setOpen(false, pointerOrKey(event));
  }, { signal });
  fullscreen.addEventListener('click', event => {
    setOpen(false, pointerOrKey(event));
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else enterFullscreen();
  }, { signal });

  document.addEventListener('fullscreenchange', render, { signal });
  for (const screen of [automatic, landscape]) screen.addEventListener('change', render, { signal });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.classList.contains('is-open')) setOpen(false, 'keyboard');
  }, { signal });
  document.addEventListener('pointerdown', event => {
    if (!menu.contains(event.target as Node)) setOpen(false);
  }, { signal });
  menu.addEventListener('focusout', event => {
    if (event.relatedTarget && !menu.contains(event.relatedTarget as Node)) setOpen(false);
  }, { signal });
  addEventListener('scroll', () => setOpen(false), { signal, passive: true });

  render();
}
