import { MEDIA } from '../../lib/sheet';
import { THEME, applyPreference } from '../../lib/preferences';
import { CHOICES } from './choices';
import { canFullscreen, enterFullscreen } from './fullscreen';

// The masthead's one reading-settings button (SPEC 4.1): view (ADR-0002), theme and full screen, in a panel
// it grows into. The choices themselves are strategies in choices.ts; the menu only routes events and renders.

export function initializeViewMenu(signal: AbortSignal) {
  const menu = document.querySelector<HTMLElement>('[data-view-menu]');
  if (!menu) return;
  const root = document.documentElement;
  const trigger = menu.querySelector<HTMLButtonElement>('.view-trigger')!;
  const fullscreen = menu.querySelector<HTMLButtonElement>('[data-fullscreen-toggle]')!;
  const automatic = matchMedia(MEDIA.sheet);
  const dark = matchMedia(THEME.system!.query);

  const containers = [...menu.querySelectorAll<HTMLElement>('[data-choices]')];

  const render = () => {
    for (const container of containers) {
      const pressed = CHOICES[container.dataset.choices!].pressed();
      container.querySelectorAll<HTMLElement>('[data-choice]').forEach(option => option.setAttribute('aria-pressed', String(option.dataset.choice === pressed)));
    }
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
  // A choice is one decision: the panel closes on it, the way a menu does.
  menu.addEventListener('click', event => {
    const option = (event.target as Element).closest<HTMLElement>('[data-choice]');
    if (!option) return;
    CHOICES[option.closest<HTMLElement>('[data-choices]')!.dataset.choices!].choose(option.dataset.choice!);
    render();
    setOpen(false, pointerOrKey(event));
  }, { signal });
  fullscreen.addEventListener('click', event => {
    setOpen(false, pointerOrKey(event));
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else enterFullscreen();
  }, { signal });

  // A system theme change applies only while the reader has not chosen one.
  dark.addEventListener('change', () => { applyPreference(THEME); render(); }, { signal });
  // Paper is always light: the theme steps aside while printing and comes back after.
  addEventListener('beforeprint', () => root.removeAttribute(THEME.attribute), { signal });
  addEventListener('afterprint', () => applyPreference(THEME), { signal });

  document.addEventListener('fullscreenchange', render, { signal });
  automatic.addEventListener('change', render, { signal });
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
