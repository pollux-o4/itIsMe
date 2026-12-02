import { MEDIA } from '../../lib/sheet';
import { THEME, VIEW, applyPreference, choosePreference, storedChoice, type Preference } from '../../lib/preferences';

// The masthead's one reading-settings button (SPEC 4.1): view (ADR-0002), theme and full screen, in a panel
// it grows into. Each choice group is one strategy over a stored preference; the menu only routes events.

interface ChoiceGroup {
  preference: Preference;
  /** Whether this screen can use the choice at all. */
  available(): boolean;
  /** The option shown as pressed. */
  pressed(): string;
  /** Applies an option; 'system' and similar non-values forget the choice. */
  choose(option: string): void;
}

export function initializeViewMenu(signal: AbortSignal) {
  const menu = document.querySelector<HTMLElement>('[data-view-menu]');
  if (!menu) return;
  const root = document.documentElement;
  const trigger = menu.querySelector<HTMLButtonElement>('.view-trigger')!;
  const fullscreen = menu.querySelector<HTMLButtonElement>('[data-fullscreen-toggle]')!;
  const automatic = matchMedia(MEDIA.sheet);
  const dark = matchMedia(THEME.system!.query);
  const canFullscreen = () => Boolean(root.requestFullscreen);

  // The chapter being read stays in place across a view switch, since sheets and flow have different heights.
  const keepPlace = (change: () => void) => {
    const reading = [...document.querySelectorAll<HTMLElement>('.slide, [data-chapter]')]
      .find(el => el.getBoundingClientRect().bottom > innerHeight / 3);
    change();
    reading?.scrollIntoView({ block: 'start', behavior: 'instant' });
  };

  const groups: Record<string, ChoiceGroup> = {
    view: {
      preference: VIEW,
      // Any screen may choose sheets (ADR-0002); without a choice the screen decides.
      available: () => true,
      pressed: () => storedChoice(VIEW) ?? (automatic.matches ? 'sheet' : 'flow'),
      choose: option => keepPlace(() => choosePreference(VIEW, option as 'sheet' | 'flow')),
    },
    theme: {
      preference: THEME,
      available: () => true,
      pressed: () => storedChoice(THEME) ?? 'system',
      choose: option => choosePreference(THEME, option === 'system' ? null : option as 'light' | 'dark'),
    },
  };
  const containers = [...menu.querySelectorAll<HTMLElement>('[data-choices]')];

  const render = () => {
    for (const container of containers) {
      const group = groups[container.dataset.choices!];
      container.hidden = !group.available();
      const pressed = group.pressed();
      container.querySelectorAll<HTMLElement>('[data-choice]').forEach(option => option.setAttribute('aria-pressed', String(option.dataset.choice === pressed)));
    }
    fullscreen.hidden = !canFullscreen();
    menu.hidden = [...containers, fullscreen].every(element => element.hidden);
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

  trigger.addEventListener('click', () => setOpen(!menu.classList.contains('is-open')), { signal });
  // A choice is one decision: the panel closes on it, the way a menu does.
  menu.addEventListener('click', event => {
    const option = (event.target as Element).closest<HTMLElement>('[data-choice]');
    if (!option) return;
    groups[option.closest<HTMLElement>('[data-choices]')!.dataset.choices!].choose(option.dataset.choice!);
    render();
    setOpen(false, pointerOrKey(event));
  }, { signal });
  fullscreen.addEventListener('click', event => {
    setOpen(false, pointerOrKey(event));
    if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return; }
    // Sheets are landscape: a phone holding them turns to landscape where the browser allows it (Android); elsewhere the reader turns it.
    const sheets = groups.view.pressed() === 'sheet';
    root.requestFullscreen({ navigationUI: 'hide' })
      .then(() => sheets ? (screen.orientation as ScreenOrientation & { lock?(o: string): Promise<void> }).lock?.('landscape') : undefined)
      .catch(() => {});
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
