import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  CANVAS,
  CHROME,
  FLOW_CONDITIONS,
  MIN_ASPECT,
  MIN_CANVAS_TEXT,
  MIN_SCREEN_TEXT,
  MIN_VIEWPORT,
  SHEET_CONDITIONS,
} from '../../src/lib/sheet';

const evalCondition = (cond: string, w: number, h: number): boolean => {
  const m = /^\((min|max)-(width|height|aspect-ratio):\s*([^)]+)\)$/.exec(cond.trim());
  if (!m) throw new Error(`Unsupported condition: ${cond}`);
  const [, bound, prop, raw] = m;
  let actual: number;
  let target: number;
  if (prop === 'aspect-ratio') {
    const [num, den] = raw.split('/').map(Number);
    actual = w / h;
    target = num / den;
  } else {
    actual = prop === 'width' ? w : h;
    target = parseFloat(raw);
  }
  return bound === 'min' ? actual >= target : actual <= target;
};

describe('sheet properties', () => {
  it('for every integer viewport (w, h), exactly one of auto sheet / flow holds', () => {
    // Uniform sizes almost never land beside the 4:3 edge, where a gap once left 1469x1102 with no rules at all.
    const anySize = fc.tuple(fc.integer({ min: 100, max: 8000 }), fc.integer({ min: 100, max: 8000 }));
    const besideEdge = fc.tuple(fc.integer({ min: 100, max: 8000 }), fc.integer({ min: -2, max: 2 }))
      .map(([h, off]) => [Math.round((h * MIN_ASPECT.width) / MIN_ASPECT.height) + off, h] as [number, number]);
    fc.assert(fc.property(fc.oneof(anySize, besideEdge), ([w, h]) => {
      const sheet = SHEET_CONDITIONS.every(c => evalCondition(c, w, h));
      const flow = FLOW_CONDITIONS.some(c => evalCondition(c, w, h));
      expect(sheet !== flow).toBe(true);
    }), { examples: [[[1469, 1102]]] });
  });

  it('at MIN_VIEWPORT, rendered text is at least MIN_SCREEN_TEXT', () => {
    const scaleX = (MIN_VIEWPORT.width - CHROME.side) / CANVAS.width;
    const scaleY = (MIN_VIEWPORT.height - CHROME.top) / CANVAS.height;
    const scale = Math.min(scaleX, scaleY);
    expect(MIN_CANVAS_TEXT * scale).toBeGreaterThanOrEqual(MIN_SCREEN_TEXT);
  });
});
