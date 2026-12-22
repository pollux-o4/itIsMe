import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { foldAt, foldReach } from '../../src/scripts/story/shared/page-fold';

const arbW = fc.double({ min: 400, max: 3000, noNaN: true });
const arbH = fc.double({ min: 300, max: 2000, noNaN: true });
const arbT = fc.double({ min: 0, max: 1, noNaN: true });

const parseMatrix = (s: string): number[] => {
  const m = /^matrix\(([^)]+)\)$/.exec(s);
  if (!m) throw new Error(`Invalid matrix: ${s}`);
  return m[1].split(',').map(Number);
};

const mul = (m: number[], n: number[]): number[] => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];

describe('DECK-002 page-fold properties', () => {
  it('DECK-002: foldAt is deterministic', () => {
    fc.assert(fc.property(arbT, arbW, arbH, (t, W, H) => {
      expect(foldAt(t, W, H)).toEqual(foldAt(t, W, H));
    }));
  });
  it('DECK-002: opacity in [0,1], equals 1 when t<=0.88, non-increasing in t', () => {
    fc.assert(fc.property(arbT, arbT, arbW, arbH, (t1, t2, W, H) => {
      const [lo, hi] = t1 <= t2 ? [t1, t2] : [t2, t1];
      const fLo = foldAt(lo, W, H), fHi = foldAt(hi, W, H);
      expect(fLo.opacity).toBeGreaterThanOrEqual(0);
      expect(fLo.opacity).toBeLessThanOrEqual(1);
      if (lo <= 0.88) expect(fLo.opacity).toBe(1);
      expect(fHi.opacity).toBeLessThanOrEqual(fLo.opacity);
    }));
  });
  it('DECK-002: every number finite and no string contains NaN or Infinity', () => {
    fc.assert(fc.property(arbT, arbW, arbH, (t, W, H) => {
      for (const v of Object.values(foldAt(t, W, H))) {
        if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true);
        else expect(v).not.toMatch(/NaN|Infinity/);
      }
    }));
  });
  // The page inside the clip box stays exactly in place: under 0.01px of drift (it was 0.4px with 4-decimal rounding).
  it('DECK-002: front * unclip is identity, so the page never drifts in its clip box', () => {
    fc.assert(fc.property(arbT, arbW, arbH, (t, W, H) => {
      const { front, unclip } = foldAt(t, W, H);
      const p = mul(parseMatrix(front), parseMatrix(unclip));
      [1, 0, 0, 1, 0, 0].forEach((id, i) => expect(Math.abs(p[i] - id)).toBeLessThanOrEqual(i < 4 ? 1e-5 : 0.01));
    }));
  });
  it('DECK-002: foldReach(W,H) >= 2*Math.hypot(W,H)', () => {
    fc.assert(fc.property(arbW, arbH, (W, H) => {
      expect(foldReach(W, H)).toBeGreaterThanOrEqual(2 * Math.hypot(W, H));
    }));
  });
});
