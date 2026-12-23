import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createGestureGate, moveOfKey, travelOf } from '../../src/scripts/story/deck/intent';

// DECK-001, DECK-011: what an input means, for every input.
describe('deck intent properties', () => {
  it('only the named keys move the deck, whatever else is pressed', () => {
    const named = ['ArrowDown', 'PageDown', 'ArrowRight', ' ', 'ArrowUp', 'PageUp', 'ArrowLeft', 'Home', 'End'];
    fc.assert(fc.property(fc.oneof(fc.constantFrom(...named, 'toString', '__proto__'), fc.string()), fc.boolean(), (key, shift) => {
      expect(moveOfKey(key, shift) !== null).toBe(named.includes(key));
    }));
    expect([moveOfKey(' '), moveOfKey(' ', true), moveOfKey('Home'), moveOfKey('End')]).toEqual([1, -1, 'first', 'last']);
  });

  it('a travel follows its longer side, and the way back is the opposite move', () => {
    const step = fc.integer({ min: -2000, max: 2000 });
    fc.assert(fc.property(step, step, (dx, dy) => {
      const there = travelOf(dx, dy), back = travelOf(-dx, -dy);
      if (!dx && !dy) { expect(there).toBeNull(); return; }
      expect(there!.length).toBe(Math.max(Math.abs(dx), Math.abs(dy)));
      expect(back).toEqual({ ...there, direction: -there!.direction });
    }));
  });

  it('events closer than the gap are one gesture, however long it lasts', () => {
    const gap = 180;
    fc.assert(fc.property(fc.array(fc.integer({ min: 1, max: 600 }), { maxLength: 60 }), waits => {
      const fresh = createGestureGate(gap);
      let time = 0;
      expect(fresh(time)).toBe(true);
      for (const wait of waits) expect(fresh(time += wait)).toBe(wait > gap);
    }));
  });
});
