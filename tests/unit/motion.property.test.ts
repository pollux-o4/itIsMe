import * as fc from 'fast-check';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cssEasing } from '../../src/scripts/story/shared/motion';

const bezierAxis = (a: number, b: number) => (s: number) =>
  ((1 - 3 * b + 3 * a) * s + (3 * b - 6 * a)) * s * s + 3 * a * s;

const bisectBezier = (x1: number, y1: number, x2: number, y2: number, t: number): number => {
  const x = bezierAxis(x1, x2);
  const y = bezierAxis(y1, y2);
  let lo = 0, hi = 1;
  for (let i = 0; i < 40; i += 1) {
    const mid = (lo + hi) * 0.5;
    if (x(mid) < t) lo = mid; else hi = mid;
  }
  return y((lo + hi) * 0.5);
};

describe('motion cssEasing properties', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('maps 0->0, 1->1, is monotone for x1,x2 in [0,1], and matches bisection', () => {
    fc.assert(fc.property(
      fc.double({ min: 0.05, max: 0.95, noNaN: true }),
      fc.double({ min: 0, max: 1, noNaN: true }),
      fc.double({ min: 0.05, max: 0.95, noNaN: true }),
      fc.double({ min: 0, max: 1, noNaN: true }),
      fc.double({ min: 0, max: 1, noNaN: true }),
      fc.double({ min: 0, max: 1, noNaN: true }),
      (x1, y1, x2, y2, t1, t2) => {
        const value = `cubic-bezier(${x1}, ${y1}, ${x2}, ${y2})`;
        vi.stubGlobal('document', { body: {} });
        vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => value }));

        const ease = cssEasing('--test-ease');
        expect(Math.abs(ease(0))).toBeLessThan(1e-6);
        expect(Math.abs(ease(1) - 1)).toBeLessThan(1e-6);

        const [lo, hi] = t1 <= t2 ? [t1, t2] : [t2, t1];
        expect(ease(hi)).toBeGreaterThanOrEqual(ease(lo) - 1e-6);
        expect(Math.abs(ease(lo) - bisectBezier(x1, y1, x2, y2, lo))).toBeLessThan(1e-3);
      },
    ), {
      // A tiny value prints in exponent form (5e-324), which must read as one number.
      examples: [[0.05, 5e-324, 0.05, 0, 0.5, 1]],
    });
  });
});
