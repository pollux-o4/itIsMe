import { isDeck, PRESENT, presentedSheet, sheets } from '../shared/deck';

// Sheets off stage are not rendered (slides.css), so their lazy pictures wait. The sheets a turn away are the ones the
// reader can see next: they are laid out and their pictures fetched and decoded while the reader reads, so a page uncovers a finished sheet.

export function stockNeighbours(signal: AbortSignal) {
  const stock = () => {
    const sheet = isDeck() ? presentedSheet() : null;
    if (!sheet || signal.aborted) return;
    const all = sheets();
    const at = all.indexOf(sheet);
    for (const neighbour of [all[at + 1], all[at - 1]]) {
      neighbour?.querySelector('.shell')?.getBoundingClientRect(); // lays it out now, so the turn does not have to
      neighbour?.querySelectorAll<HTMLImageElement>('img[loading="lazy"]').forEach(image => {
        image.loading = 'eager';
        image.decode().catch(() => {}); // a picture that fails here fails the same way on its sheet
      });
    }
  };
  // The sheet in front of the reader comes first: neighbours wait for the page to load and the browser to be idle.
  const whenIdle = () => { 'requestIdleCallback' in window ? window.requestIdleCallback(stock, { timeout: 500 }) : setTimeout(stock, 50); };
  const begin = () => { whenIdle(); window.addEventListener(PRESENT, whenIdle, { signal }); };
  if (document.readyState === 'complete') begin();
  else window.addEventListener('load', begin, { once: true, signal });
}
