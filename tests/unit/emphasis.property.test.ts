import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { emphasisParts, plainText } from '../../src/lib/emphasis';

const safeChunk = fc.string({ maxLength: 20 }).filter(s => !s.includes('*'));
const nonBlankChunk = safeChunk.filter(s => s.trim().length > 0);

describe('emphasis properties', () => {
  it('joining emphasisParts equals plainText and preserves all non-marker text', () => {
    fc.assert(fc.property(
      fc.array(fc.tuple(safeChunk, nonBlankChunk), { maxLength: 6 }),
      safeChunk,
      (pairs, tail) => {
        const input = pairs.map(([plain, strong]) => `${plain}**${strong}**`).join('') + tail;
        const expected = pairs.map(([plain, strong]) => `${plain}${strong}`).join('') + tail;
        expect(emphasisParts(input).map(p => p.text).join('')).toBe(plainText(input));
        expect(plainText(input)).toBe(expected);
      },
    ));
  });

  it('rejects unclosed or empty ** markers', () => {
    fc.assert(fc.property(safeChunk, safeChunk, (a, b) => {
      expect(() => emphasisParts(`${a}**${b}`)).toThrow();
    }));
    fc.assert(fc.property(safeChunk, safeChunk, fc.string({ unit: fc.constantFrom(' ', '\t', '\n'), maxLength: 5 }), (a, b, ws) => {
      expect(() => emphasisParts(`${a}**${ws}**${b}`)).toThrow();
    }));
  });

  it('keeps concrete examples from check-emphasis.mjs', () => {
    expect(emphasisParts('내 역할: **팀장** / 개발')).toEqual([
      { text: '내 역할: ', strong: false },
      { text: '팀장', strong: true },
      { text: ' / 개발', strong: false },
    ]);
    expect(plainText('**시간순 평가**\n팀 실험 **R² 0.81**')).toBe('시간순 평가\n팀 실험 R² 0.81');
    expect(plainText('**<img onerror=alert(1)>**')).toBe('<img onerror=alert(1)>');
  });
});
