import { createChapterMap } from './shared/chapter-map';
import { reducedMotion } from './shared/media';
import { createAnchorScroller } from './shared/anchor-scroll';
import { isScrollLocked } from './shared/scroll-lock';
import { createReaderMotion } from './shared/reader-motion';
import { createSelection } from './shared/selection';
import { isDeck, PRESENT, presentedSheet, sheets } from './shared/deck';

export function initializeNavigation(signal: AbortSignal) {
  const navLinks = [...document.querySelectorAll<HTMLAnchorElement>('.story-nav a')];
  const sections = [...document.querySelectorAll<HTMLElement>('[data-chapter]')];
  const nav = document.querySelector<HTMLElement>('.story-nav');
  const masthead = document.querySelector<HTMLElement>('.masthead');
  const progress = document.querySelector<HTMLElement>('.reading-progress span');
  const motion = reducedMotion();
  const chapters = createChapterMap(sections);
  const current = createSelection(navLinks, link => link.hash.slice(1), (link, on) => {
    if (on) link.setAttribute('aria-current', 'location'); else link.removeAttribute('aria-current');
  });
  /** px read one way since the last turn: positive down, negative up. */
  let run = 0;
  let frame = 0;
  // Viewport reads are lazy: reading innerHeight during init forces the first layout synchronously.
  let edge: number | undefined;
  const readingEdge = () => (edge ??= Math.max(140, window.innerHeight * 0.25));
  const reader = createReaderMotion(sheets(), readingEdge);

  /** Where the reader is: in a deck, the sheet shown (deck.ts); in flow, the scroll position. */
  function where() {
    if (isDeck()) {
      const sheet = presentedSheet();
      const all = sheets();
      const chapter = sheet?.closest<HTMLElement>('[data-chapter]') ?? undefined;
      return { active: chapter, progress: all.length > 1 && sheet ? all.indexOf(sheet) / (all.length - 1) : 0, scrolled: Boolean(sheet && all.indexOf(sheet) > 0) };
    }
    const y = window.scrollY;
    reader.start();
    return { ...chapters.locate(y, readingEdge()), scrolled: y > 24 };
  }

  function updateLocation() {
    frame = 0;
    const state = where();
    if (progress) progress.style.transform = `scaleX(${state.progress})`;
    masthead?.classList.toggle('is-scrolled', state.scrolled);
    const id = state.active?.id ?? '';
    if (!current.select(id)) return;
    const link = current.get(id);
    if (nav && link && nav.scrollWidth > nav.clientWidth) {
      nav.scrollTo({ left: link.offsetLeft - nav.clientWidth / 2 + link.offsetWidth / 2, behavior: motion.matches ? 'instant' : 'smooth' });
    }
  }

  function scheduleLocation() {
    if (!frame) frame = requestAnimationFrame(updateLocation);
  }
  function relayout() {
    chapters.invalidate();
    reader.invalidate();
    scheduleLocation();
  }

  function updateMasthead() {
    // Scrolling while a modal holds the scroll lock is not the reader moving, nor is anything on a stage.
    if (isScrollLocked() || isDeck()) return reader.reset();
    const moved = reader.step();
    run = Math.sign(moved) === -Math.sign(run) ? moved : run + moved;
    if (window.scrollY < 120 || run <= -12) masthead?.classList.remove('is-scroll-hidden');
    else if (run >= 24 && !masthead?.contains(document.activeElement)) masthead?.classList.add('is-scroll-hidden');
    scheduleLocation();
  }

  window.addEventListener('scroll', updateMasthead, { passive: true, signal });
  window.addEventListener(PRESENT, scheduleLocation, { signal });
  window.addEventListener('resize', () => {
    if (!isScrollLocked()) masthead?.classList.remove('is-scroll-hidden');
    edge = undefined;
    reader.reset();
    run = 0;
    relayout();
  }, { signal });
  masthead?.addEventListener('focusin', () => masthead.classList.remove('is-scroll-hidden'), { signal });
  document.addEventListener('toggle', relayout, { capture: true, signal });
  // Observe layout first: even reading scrollY during initialization forces a full reflow.
  // Any chapter resizing moves every chapter below it, so one change invalidates the whole map.
  const observer = new ResizeObserver(relayout);
  sections.forEach(section => observer.observe(section));
  signal.addEventListener('abort', () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    masthead?.classList.remove('is-scroll-hidden');
  }, { once: true });
}

export function initializeAnchors(signal: AbortSignal) {
  const scroller = createAnchorScroller(signal);
  const targetOf = (hash: string) => {
    const target = hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
    if (target instanceof HTMLDetailsElement) target.open = true;
    return target;
  };
  // One delegated listener instead of one per in-page link; the scroll is ours, so the hash is pushed without a native jump.
  document.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href^="#"]');
    const target = link && targetOf(link.hash);
    if (!target) return;
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null, '', link.hash);
    scroller.go(target);
    // After the move: on a sheet off stage nothing can take the focus.
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }, { signal });
  window.addEventListener('hashchange', () => {
    const target = targetOf(location.hash);
    if (target) scroller.go(target);
  }, { signal });
  // The page owns scroll position: restored offsets land wrong while off-screen chapters still hold estimated
  // heights. A reload starts from the top; an arriving link with a hash lands on its target.
  history.scrollRestoration = 'manual';
  const reload = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'reload';
  if (reload && location.hash) history.replaceState(null, '', location.pathname + location.search);
  const target = reload ? null : targetOf(location.hash);
  if (target) scroller.go(target, false);
  else if (reload) window.scrollTo({ top: 0, behavior: 'instant' });
}
