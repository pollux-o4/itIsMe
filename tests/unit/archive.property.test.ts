import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { archiveSheets } from '../../src/lib/archive';

describe('archive properties', () => {
  it('archiveSheets preserves every group in order and never produces empty sheets when input is non-empty', () => {
    fc.assert(fc.property(
      fc.array(
        fc.record({ id: fc.integer(), works: fc.array(fc.integer(), { maxLength: 6 }) }),
        { minLength: 1, maxLength: 15 },
      ),
      groups => {
        const sheets = archiveSheets(groups);
        expect(sheets.flat()).toEqual(groups);
        for (const sheet of sheets) expect(sheet.length).toBeGreaterThan(0);
      },
    ));
  });
});
