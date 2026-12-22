import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { badgeSides, edgeGaps, type Mark } from '../../src/lib/mark-badges';

const arbMark: fc.Arbitrary<Mark> = fc.record({
  x: fc.double({ min: 0, max: 0.9, noNaN: true }),
  y: fc.double({ min: 0, max: 0.9, noNaN: true }),
  w: fc.double({ min: 0.01, max: 0.2, noNaN: true }),
  h: fc.double({ min: 0.01, max: 0.2, noNaN: true }),
}).map(m => ({ ...m, w: Math.min(m.w, 1 - m.x), h: Math.min(m.h, 1 - m.y) }));

describe('mark-badges properties', () => {
  it('returns one valid side per mark and picks the nearest edge for a single mark', () => {
    const valid = new Set(['left', 'right', 'top', 'bottom']);
    fc.assert(fc.property(
      fc.array(arbMark, { minLength: 1, maxLength: 12 }),
      fc.double({ min: 0.5, max: 2.5, noNaN: true }),
      (marks, ratio) => {
        const sides = badgeSides(marks, ratio);
        expect(sides).toHaveLength(marks.length);
        for (const s of sides) expect(valid.has(s)).toBe(true);

        const firstGaps = edgeGaps(marks[0], ratio);
        const minGap = Math.min(...Object.values(firstGaps));
        expect(firstGaps[sides[0]]).toBe(minGap);
      },
    ));
  });
});
