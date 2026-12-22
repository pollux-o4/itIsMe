import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createSelection } from '../../src/scripts/story/shared/selection';

type StubEl = { id: string; key: string | undefined; active: boolean };

describe('selection properties', () => {
  it('matches a naive model: at most one key active and select touches only changed items', () => {
    const keys = ['a', 'b', 'c', 'd'];
    fc.assert(fc.property(
      fc.array(fc.record({ key: fc.option(fc.constantFrom(...keys), { nil: undefined }) }), { maxLength: 15 }),
      fc.array(fc.constantFrom(...keys), { maxLength: 20 }),
      (defs, ops) => {
        const items: StubEl[] = defs.map((d, i) => ({ id: String(i), key: d.key, active: false }));
        const touched: StubEl[] = [];
        const sel = createSelection(
          items as unknown as Element[],
          el => (el as unknown as StubEl).key,
          (el, active) => {
            const s = el as unknown as StubEl;
            s.active = active;
            touched.push(s);
          },
        );
        let model: string | undefined;
        for (const key of ops) {
          const prev = model;
          touched.length = 0;
          const changed = sel.select(key);
          model = key;
          expect(changed).toBe(key !== prev);
          expect(sel.current).toBe(model);
          for (const item of items) {
            expect(item.active).toBe(item.key !== undefined && item.key === model);
          }
          for (const t of touched) {
            expect(t.key === prev || t.key === key).toBe(true);
          }
        }
      },
    ));
  });
});
