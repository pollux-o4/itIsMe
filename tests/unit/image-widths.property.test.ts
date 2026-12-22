import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { imageWidths } from '../../src/lib/image-widths';

describe('image-widths properties', () => {
  it('is strictly sorted, unique, ends at sourceWidth, and neighbours are at most ~1.35x apart', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 8000 }), sourceWidth => {
      const widths = imageWidths(sourceWidth);
      expect(widths.length).toBeGreaterThanOrEqual(1);
      expect(widths.at(-1)).toBe(sourceWidth);
      expect(new Set(widths).size).toBe(widths.length);
      for (let i = 1; i < widths.length; i += 1) {
        expect(widths[i]).toBeGreaterThan(widths[i - 1]);
        expect(widths[i] / widths[i - 1]).toBeLessThanOrEqual(1.35);
      }
    }));
  });
});
