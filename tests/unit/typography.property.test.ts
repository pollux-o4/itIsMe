import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { INVISIBLE_MARKS, numberRuns, SOFT_HYPHEN, softHyphenate } from '../../src/lib/typography';

const show = (text: string) => softHyphenate(text).replaceAll(SOFT_HYPHEN, '|');
const marked = (text: string) => numberRuns(text).map(r => r.whole ? `[${r.text}]` : r.text).join('');

describe('typography properties', () => {
  it('removing soft hyphens restores the original text', () => {
    fc.assert(fc.property(fc.string({ maxLength: 120 }), text => {
      expect(softHyphenate(text).replaceAll(SOFT_HYPHEN, '')).toBe(text);
    }));
  });

  it('joining numberRuns restores the original text', () => {
    fc.assert(fc.property(fc.string({ maxLength: 120 }), text => {
      expect(numberRuns(text).map(r => r.text).join('')).toBe(text);
    }));
  });

  it('leaves lowercase words under seven letters untouched', () => {
    const shortWord = fc.string({ unit: fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'), minLength: 1, maxLength: 6 });
    fc.assert(fc.property(shortWord, word => {
      expect(softHyphenate(word)).toBe(word);
    }));
  });

  it('keeps concrete examples from check-typography.mjs', () => {
    expect(show('MemoIvy')).toBe('Memo|Ivy');
    expect(show('md2ebook')).toBe('md|2|ebook');
    expect(show('Transformer')).toBe('Trans|former');
    expect(show('Android 출시')).toBe('An|droid 출시');
    expect(show('Vision 구현')).toBe('Vision 구현');
    expect(show('웹·Android')).toBe('웹·An|droid');
    expect(softHyphenate('md2ebook').replace(INVISIBLE_MARKS, '')).toBe('md2ebook');

    expect(marked('보고 0.98을 냈습니다.')).toBe('보고 [0.98을] 냈습니다.');
    expect(marked('RMSE 22.3 → 17.9, R² 0.71')).toBe('RMSE [22.3] → [17.9,] R² [0.71]');
    expect(marked('숫자 없음')).toBe('숫자 없음');
    expect(marked('https://example.test/a1b2c3d4')).toBe('https://example.test/a1b2c3d4');
  });
});
