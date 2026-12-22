// Layout invariants every viewport must hold. Runs inside the page (page.evaluate), so it is self-contained:
// one DOM pass collects text boxes, then each rule (a strategy) reads that snapshot and returns violations.
export interface Violation { rule: string; where: string; detail: string }

export function auditLayout(): Violation[] {
  const TOLERANCE = 1;
  const describe = (el: Element) => {
    const id = el.closest('[id]')?.id;
    const cls = el.classList.length ? `.${[...el.classList].join('.')}` : '';
    return `${id ? `#${id} ` : ''}${el.tagName.toLowerCase()}${cls} "${(el.textContent ?? '').trim().slice(0, 30)}"`;
  };
  const isShown = (el: Element) => {
    if (el.closest('[hidden], [aria-hidden="true"], .sr-only, details:not([open]) > :not(summary), details:not([open]) > :not(summary) *, dialog:not([open])')) return false;
    const style = getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) > 0;
  };

  // Snapshot: leaf text blocks with the page-space boxes of their rendered lines (glyphs, not element boxes),
  // built once and shared by every rule. Collisions only matter inside one chapter.
  const TEXT = 'h1, h2, h3, h4, p, li, dt, dd, figcaption, summary, a, button, label, .tile-name, .question-label';
  const range = document.createRange();
  const blocks = [...document.querySelectorAll<HTMLElement>(`main ${TEXT}, footer ${TEXT}`)]
    .filter(el => isShown(el) && (el.textContent ?? '').trim() && !el.querySelector(TEXT))
    .map(el => {
      // Only text a sighted reader sees: screen-reader-only and hidden descendants have boxes but no glyphs on screen.
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const rects: DOMRect[] = [];
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent?.trim() || !isShown(node.parentElement!)) continue;
        range.selectNodeContents(node);
        rects.push(...range.getClientRects());
      }
      // Lines a clamp or overflow clip hides are not on screen: keep only the part inside the clipping box.
      const clipper = [el, el.parentElement].find(node => node && getComputedStyle(node).overflow !== 'visible');
      const clip = clipper?.getBoundingClientRect() ?? { top: -Infinity, bottom: Infinity, left: -Infinity, right: Infinity };
      const lines = rects
        .map(r => ({ top: Math.max(r.top, clip.top), bottom: Math.min(r.bottom, clip.bottom), left: Math.max(r.left, clip.left), right: Math.min(r.right, clip.right) }))
        .filter(r => r.right - r.left > 0 && r.bottom - r.top > 0)
        .map(r => ({ ...r, top: r.top + scrollY, bottom: r.bottom + scrollY }));
      const chapter = el.closest('[data-chapter], footer');
      return { el, chapter, lines, top: Math.min(...lines.map(l => l.top)), bottom: Math.max(...lines.map(l => l.bottom)) };
    })
    .filter(b => b.lines.length);
  const linesMeet = (a: typeof blocks[number], b: typeof blocks[number]) => a.lines.some(x => b.lines.some(y =>
    Math.min(x.right, y.right) - Math.max(x.left, y.left) > 2 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 2));

  const rules: Record<string, () => Violation[]> = {
    // Nothing pushes the page sideways.
    'no-horizontal-scroll': () => document.documentElement.scrollWidth > innerWidth + TOLERANCE
      ? [{ rule: 'no-horizontal-scroll', where: 'document', detail: `${document.documentElement.scrollWidth}px > ${innerWidth}px` }]
      : [],

    // No two unrelated text blocks overlap. Sweep line by top edge: O(n log n + k) instead of all pairs.
    'text-collision': () => {
      const sorted = [...blocks].sort((a, b) => a.top - b.top);
      const active: typeof blocks = [];
      const found: Violation[] = [];
      for (const b of sorted) {
        for (let i = active.length - 1; i >= 0; i--) if (active[i].bottom <= b.top + TOLERANCE) active.splice(i, 1);
        for (const a of active) {
          if (a.chapter !== b.chapter || a.el.contains(b.el) || b.el.contains(a.el)) continue;
          if (linesMeet(a, b)) found.push({ rule: 'text-collision', where: describe(b.el), detail: `overlaps ${describe(a.el)}` });
        }
        active.push(b);
      }
      return found;
    },

    // A word is never split across two lines except at an author-marked soft hyphen (softHyphenate).
    'split-word': () => {
      const found: Violation[] = [];
      // Lines are told apart by their top edge, which only holds for text that is not rotated.
      const rotated = (el: Element | null): boolean => {
        for (; el; el = el.parentElement) {
          const { transform, rotate } = getComputedStyle(el);
          if ((rotate && rotate !== 'none') || (transform !== 'none' && new DOMMatrixReadOnly(transform).b !== 0)) return true;
        }
        return false;
      };
      for (const { el } of blocks.filter(b => !rotated(b.el))) {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const text = node.textContent ?? '';
          for (const match of text.matchAll(/[^\s·/—–\-\u00AD]{2,}/g)) {
            // Compare the line of the first and last glyph. A whole-word range is unreliable: after a soft-hyphen
            // break Chrome attaches the rendered hyphen to the next word's rects. Raw lines (not clipped) on purpose:
            // a word cut off by a clamp still reads as broken.
            const lineOf = (at: number) => {
              range.setStart(node, at);
              range.setEnd(node, at + 1);
              const rects = [...range.getClientRects()].filter(r => r.width > 0);
              return Math.round(rects.at(-1)?.top ?? NaN);
            };
            const start = match.index!, end = start + match[0].length - 1;
            const first = lineOf(start), last = lineOf(end);
            if (Number.isFinite(first) && Number.isFinite(last) && first !== last) found.push({ rule: 'split-word', where: describe(el), detail: `"${match[0]}" breaks across lines` });
          }
        }
      }
      return found;
    },

    // Every chapter's content keeps equal left and right edges inside the viewport.
    'equal-edges': () => [...document.querySelectorAll<HTMLElement>('main > section > .shell, main > section > div > .shell, footer > .shell')]
      .filter(isShown)
      .flatMap(shell => {
        const r = shell.getBoundingClientRect();
        const left = r.left, right = innerWidth - r.right;
        return Math.abs(left - right) > 2 ? [{ rule: 'equal-edges', where: describe(shell), detail: `left ${left.toFixed(0)}px ≠ right ${right.toFixed(0)}px` }] : [];
      }),

    // Every picture that loaded has pixels (no broken source); hidden ones (closed rows, print-only) are skipped.
    'image-renders': () => [...document.images]
      .filter(image => isShown(image) && image.complete && image.naturalWidth === 0)
      .map(image => ({ rule: 'image-renders', where: describe(image), detail: `broken source ${image.currentSrc || image.src}` })),

    // The headline is whole on the first screen.
    'hero-on-first-screen': () => {
      const h1 = document.querySelector('h1');
      if (!h1) return [];
      const r = h1.getBoundingClientRect();
      return r.bottom + scrollY > innerHeight ? [{ rule: 'hero-on-first-screen', where: 'h1', detail: `ends at ${Math.round(r.bottom + scrollY)}px, screen ${innerHeight}px` }] : [];
    },
  };

  return Object.values(rules).flatMap(rule => rule());
}
