import * as fc from 'fast-check';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createReaderMotion } from '../../src/scripts/story/shared/reader-motion';

afterEach(() => vi.unstubAllGlobals());

describe('reader motion properties', () => {
  it('counts exactly what the reader scrolled, whatever is laid out above them in between', () => {
    const size = fc.integer({ min: 200, max: 1500 });
    const act = fc.oneof(
      fc.record({ scroll: fc.integer({ min: -150, max: 150 }) }),
      fc.record({ grow: fc.integer({ min: -100, max: 900 }) }),
    );
    fc.assert(fc.property(fc.array(size, { minLength: 4, maxLength: 12 }), fc.array(act, { maxLength: 30 }), (heights, acts) => {
      const win = { scrollY: heights[0] + 10, innerHeight: 800 };
      vi.stubGlobal('window', win);
      vi.stubGlobal('document', { documentElement: { scrollHeight: 1e6 } });
      const sheets = heights.map((_, i) => ({
        getBoundingClientRect: () => ({ top: heights.slice(0, i).reduce((sum, h) => sum + h, 0) - win.scrollY }),
      })) as unknown as HTMLElement[];
      const reader = createReaderMotion(sheets, () => 200);
      reader.start();
      for (const step of acts) {
        if ('scroll' in step) {
          win.scrollY += step.scroll;
          expect(reader.step()).toBe(step.scroll);
        } else if (win.scrollY > heights[0] + 200) {
          // The first sheet, wholly above, changes height; the browser keeps the page on screen still.
          heights[0] += step.grow;
          win.scrollY += step.grow;
          reader.invalidate();
          expect(Math.abs(reader.step())).toBe(0);
        }
      }
    }));
  });
});
