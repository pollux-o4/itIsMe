import type { Direction } from './intent';
import { PRESENT, presentedSheet, sheets } from '../shared/deck';

/** The masthead's pager (SPEC 4.1): where the reader is in the deck, and a visible way to turn. */
export function initializePagerControls(go: (direction: Direction) => void, signal: AbortSignal) {
  const pager = document.querySelector<HTMLElement>('[data-deck-pager]');
  if (!pager) return;
  const position = pager.querySelector<HTMLElement>('[data-deck-position]')!;
  const buttons = [...pager.querySelectorAll<HTMLButtonElement>('[data-turn]')];
  const directionOf = (button: HTMLButtonElement) => Number(button.dataset.turn) as Direction;

  const render = () => {
    const sheet = presentedSheet();
    const index = sheet ? sheets().indexOf(sheet) : 0;
    position.textContent = `${index + 1} / ${sheets().length}`;
    // aria-disabled, not disabled: a reader pressing the button to the last sheet keeps the focus.
    for (const button of buttons) button.setAttribute('aria-disabled', String(!sheets()[index + directionOf(button)]));
  };
  pager.addEventListener('click', event => {
    const button = (event.target as Element).closest<HTMLButtonElement>('[data-turn]');
    if (button) go(directionOf(button)); // past either end there is no sheet, so the turn does nothing
  }, { signal });
  window.addEventListener(PRESENT, render, { signal });
  render();
}
