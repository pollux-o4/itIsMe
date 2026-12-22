import * as fc from 'fast-check';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createChapterMap } from '../../src/scripts/story/shared/chapter-map';

describe('chapter-map properties', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('locate() matches a linear-scan oracle over stub sections', () => {
    fc.assert(fc.property(
      fc.array(fc.integer({ min: 100, max: 1200 }), { minLength: 1, maxLength: 12 }),
      fc.integer({ min: 0, max: 5000 }),
      fc.integer({ min: 0, max: 600 }),
      (heights, y, readingEdge) => {
        let top = 0;
        const rects = heights.map(h => {
          const r = { top, bottom: top + h };
          top += h;
          return r;
        });
        const sections = rects.map(r => ({ getBoundingClientRect: () => r })) as unknown as HTMLElement[];
        vi.stubGlobal('window', { scrollY: 0, innerHeight: 800 });
        vi.stubGlobal('document', { documentElement: { scrollHeight: top } });

        const map = createChapterMap(sections);
        const got = map.locate(y, readingEdge);

        const linearLast = (line: number) => {
          let found = -1;
          for (let i = 0; i < rects.length; i += 1) {
            if (rects[i].top <= line) found = i;
          }
          return found;
        };
        const expectedActive = Math.max(0, linearLast(y + readingEdge));
        const scrollable = top - 800;
        const expectedProgress = scrollable > 0 ? Math.min(1, Math.max(0, y / scrollable)) : 0;

        expect(got.active).toBe(sections[expectedActive]);
        expect(got.progress).toBe(expectedProgress);
      },
    ));
  });
});
