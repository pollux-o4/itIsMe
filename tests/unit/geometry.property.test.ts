import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { clampView, fitRatio, invertTransform, panBy, toTransform, zoomAround } from '../../src/scripts/story/shared/geometry';

const arbSize = fc.record({
  width: fc.double({ min: 1, max: 5000, noNaN: true }),
  height: fc.double({ min: 1, max: 5000, noNaN: true }),
});
const arbRatio = fc.double({ min: 0.1, max: 10, noNaN: true });
const arbView = fc.record({
  scale: fc.double({ min: 0.1, max: 10, noNaN: true }),
  x: fc.double({ min: -10000, max: 10000, noNaN: true }),
  y: fc.double({ min: -10000, max: 10000, noNaN: true }),
});

describe('geometry properties', () => {
  it('fitRatio stays inside room and maxWidth and preserves ratio within rounding', () => {
    fc.assert(fc.property(arbSize, arbRatio, fc.double({ min: 1, max: 5000, noNaN: true }), (room, ratio, maxWidth) => {
      const box = fitRatio(room, ratio, maxWidth);
      expect(box.width).toBeGreaterThanOrEqual(0);
      expect(box.height).toBeGreaterThanOrEqual(0);
      // Rounding can push an integer pixel up by at most 0.5px.
      expect(box.width).toBeLessThanOrEqual(Math.min(room.width, maxWidth) + 0.5);
      expect(box.height).toBeLessThanOrEqual(room.height + 0.5);
      if (box.width > 0 && box.height > 0) {
        const expectedH = Math.round(Math.min(room.width, room.height * ratio, maxWidth) / ratio);
        expect(box.height).toBe(expectedH);
      }
    }));
  });

  it('clampView always covers the frame and is idempotent', () => {
    fc.assert(fc.property(arbView, arbSize, (view, frame) => {
      const c = clampView(view, frame);
      expect(c.scale).toBeGreaterThanOrEqual(1);
      expect(c.x).toBeLessThanOrEqual(0);
      expect(c.y).toBeLessThanOrEqual(0);
      expect(c.x).toBeGreaterThanOrEqual(frame.width * (1 - c.scale));
      expect(c.y).toBeGreaterThanOrEqual(frame.height * (1 - c.scale));
      expect(clampView(c, frame)).toEqual(c);
    }));
  });

  it('zoomAround keeps scale in [1, max] and preserves the point under the pointer when unclamped', () => {
    fc.assert(fc.property(
      arbSize,
      fc.double({ min: 1, max: 6, noNaN: true }),
      fc.double({ min: 1, max: 10, noNaN: true }),
      fc.double({ min: 0, max: 1, noNaN: true }),
      fc.double({ min: 0, max: 1, noNaN: true }),
      fc.double({ min: 0.2, max: 8, noNaN: true }),
      (frame, max, next, fx, fy, rawScale) => {
        const scale = Math.min(max, Math.max(1, rawScale));
        const view = { scale, x: frame.width * (1 - scale) * 0.5, y: frame.height * (1 - scale) * 0.5 };
        const px = fx * frame.width;
        const py = fy * frame.height;
        const zoomed = zoomAround(view, next, px, py, frame, max);
        expect(zoomed.scale).toBeGreaterThanOrEqual(1);
        expect(zoomed.scale).toBeLessThanOrEqual(Math.max(1, max));
        const clampedX = zoomed.x === 0 || zoomed.x === frame.width * (1 - zoomed.scale);
        const clampedY = zoomed.y === 0 || zoomed.y === frame.height * (1 - zoomed.scale);
        if (!clampedX) {
          expect(Math.abs((px - zoomed.x) / zoomed.scale - (px - view.x) / view.scale)).toBeLessThan(1e-9);
        }
        if (!clampedY) {
          expect(Math.abs((py - zoomed.y) / zoomed.scale - (py - view.y) / view.scale)).toBeLessThan(1e-9);
        }
      },
    ));
  });

  it('panBy by d then -d returns when unclamped', () => {
    fc.assert(fc.property(
      arbSize,
      fc.double({ min: 1.5, max: 5, noNaN: true }),
      fc.double({ min: -50, max: 50, noNaN: true }),
      fc.double({ min: -50, max: 50, noNaN: true }),
      (frame, scale, dx, dy) => {
        const start = { scale, x: frame.width * (1 - scale) * 0.5, y: frame.height * (1 - scale) * 0.5 };
        const moved = panBy(start, dx, dy, frame);
        const unclampedX = moved.x === start.x + dx;
        const unclampedY = moved.y === start.y + dy;
        const back = panBy(moved, -dx, -dy, frame);
        if (unclampedX) expect(Math.abs(back.x - start.x)).toBeLessThan(1e-9);
        if (unclampedY) expect(Math.abs(back.y - start.y)).toBeLessThan(1e-9);
      },
    ));
  });

  it('keeps concrete examples from check-geometry.mjs', () => {
    expect(fitRatio({ width: 300, height: 500 }, 2)).toEqual({ width: 300, height: 150 });
    expect(fitRatio({ width: 900, height: 200 }, 2)).toEqual({ width: 400, height: 200 });
    expect(fitRatio({ width: 900, height: 500 }, 2, 250)).toEqual({ width: 250, height: 125 });
    expect(fitRatio({ width: 100.6, height: 500 }, 3)).toEqual({ width: 101, height: 34 });
    expect(invertTransform(
      { left: 10, top: 80, width: 120, height: 90 },
      { left: 40, top: 20, width: 240, height: 30 },
    )).toBe('translate(-30px, 60px) scale(0.5, 3)');
    expect(toTransform({ scale: 2.5, x: -12, y: 3 })).toBe('translate(-12px, 3px) scale(2.5)');
  });
});
