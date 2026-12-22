import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { groupBy, splitLabel, stackCerts } from '../../src/lib/timeline';

describe('timeline properties', () => {
  it('groupBy keeps every item once and preserves order within each bucket', () => {
    fc.assert(fc.property(
      fc.array(fc.record({ k: fc.integer({ min: 0, max: 5 }), v: fc.integer() }), { maxLength: 30 }),
      items => {
        const groups = groupBy(items, x => x.k);
        const total = [...groups.values()].reduce((s, g) => s + g.length, 0);
        expect(total).toBe(items.length);
        for (const [k, group] of groups) {
          expect(group).toEqual(items.filter(x => x.k === k));
        }
      },
    ));
  });

  it('splitLabel concatenates back to the original string', () => {
    fc.assert(fc.property(fc.string({ maxLength: 40 }), text => {
      const { name, note } = splitLabel(text);
      expect(name + note).toBe(text);
    }));
  });

  it('stackCerts returns all certs in order with positive rows and drops a row within 2 months', () => {
    fc.assert(fc.property(
      fc.array(fc.integer({ min: 1, max: 12 }), { maxLength: 12 }).map(ms => [...ms].sort((a, b) => a - b)),
      months => {
        const certs = months.map((month, id) => ({ month, id }));
        const stacked = stackCerts(certs);
        expect(stacked.map(s => s.cert)).toEqual(certs);
        for (let i = 0; i < stacked.length; i += 1) {
          expect(stacked[i].row).toBeGreaterThanOrEqual(1);
          if (i > 0 && stacked[i].cert.month - stacked[i - 1].cert.month <= 2) {
            expect(stacked[i].row).toBe(stacked[i - 1].row + 1);
          } else {
            expect(stacked[i].row).toBe(1);
          }
        }
      },
    ));
  });
});
