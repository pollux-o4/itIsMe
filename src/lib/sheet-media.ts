// PostCSS plugin: expands `@media (--sheet)` / `@media (--flow)` (the @custom-media syntax) from the variant table
// in sheet.ts, so the thresholds and the reader's view choice live in one place and CSS only names the condition.
import { MIN_SCALE, VARIANTS } from './sheet.ts';
import type { View } from './preferences.ts';

const NAMED = /^\(--(\w+)\)$/;

// Minimal structural types for the PostCSS nodes this plugin touches (postcss ships with Vite; no extra dependency).
interface Rule { selectors: string[]; parent?: { type: string; name?: string } }
interface AtRule {
  params: string;
  clone(overrides: { params: string }): AtRule;
  walkRules(visit: (rule: Rule) => void): void;
  before(node: AtRule): void;
  remove(): void;
  error(message: string): Error;
}

/** Applies a gate on <html> to a selector without changing its specificity. */
export const gateSelector = (selector: string, gate: string) =>
  /^html\b/.test(selector) ? selector.replace(/^html/, `html:where(${gate})`) : `:where(html${gate}) ${selector}`;

/** `sheet(min-scale)` in a CSS value: the smallest canvas zoom (sheet.ts), so CSS never restates the number. */
const MIN_SCALE_TOKEN = /sheet\(min-scale\)/g;

export const sheetMedia = {
  postcssPlugin: 'sheet-media',
  Declaration(decl: { value: string }) {
    if (decl.value.includes('sheet(')) decl.value = decl.value.replace(MIN_SCALE_TOKEN, String(MIN_SCALE));
  },
  AtRule: {
    media(media: AtRule) {
      const queries = media.params.split(',').map(query => query.trim());
      const named = queries.filter(query => query.includes('(--'));
      if (!named.length) return;
      const plain = queries.filter(query => !query.includes('(--'));
      if (plain.length) media.before(media.clone({ params: plain.join(', ') }));
      for (const query of named) {
        const name = NAMED.exec(query)?.[1];
        if (!name || !(name in VARIANTS)) throw media.error(`Unknown or combined custom media "${query}"; use (--sheet) or (--flow) alone`);
        for (const { gate, media: params } of VARIANTS[name as View]) {
          const variant = media.clone({ params });
          variant.walkRules(rule => {
            if (rule.parent?.type === 'atrule' && /keyframes$/.test(rule.parent.name ?? '')) return;
            rule.selectors = rule.selectors.map(selector => gateSelector(selector, gate));
          });
          media.before(variant);
        }
      }
      media.remove();
    },
  },
};

