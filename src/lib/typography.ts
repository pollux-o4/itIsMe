// Line-breaking helpers: how prose breaks in narrow slots, decided once at build time.
/**
 * Marks where a long Latin word may break, for labels in slots narrower than the word (timeline tiles).
 * Soft hyphens go at camelCase and letter/digit seams first, then a part still `max` letters or longer
 * splits once after a vowel near its middle. Breaks stay hidden unless the line needs one. O(n) in the text.
 */
export const SOFT_HYPHEN = '­';
export const softHyphenate = (text: string, max = 7): string => text.replace(/[A-Za-z0-9]{5,}/g, word =>
  word
    .split(/(?<=[a-z])(?=[A-Z])|(?<=[A-Za-z])(?=\d)|(?<=\d)(?=[A-Za-z])/)
    .map(part => {
      if (part.length < max) return part;
      const middle = part.length >> 1;
      // Nearest syllable seam to the middle (V|CV, or between consonants unless the second is r/l: "An-droid"),
      // keeping two letters before and three after.
      const seams = [...part.matchAll(/(?<=[aeiouy])(?=[^aeiouy\d][aeiouy])|(?<=[^aeiouy\d])(?=[^aeiouy\drl])/gi)]
        .map(m => m.index!).filter(i => i >= 2 && i <= part.length - 3)
        .sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle));
      const at = seams[0] ?? middle;
      return part.slice(0, at) + SOFT_HYPHEN + part.slice(at);
    })
    .join(SOFT_HYPHEN));

/**
 * Splits prose into runs so a short token holding a digit ("0.98을", "17.9,", "R²") or a Hangul·Latin pair
 * ("웹·Android", which engines break before the dot) renders unbroken.
 * WebKit breaks after the point in "0.98" even under keep-all and ignores word joiners, so the
 * renderer wraps `whole` runs in a nowrap span. Tokens over `max` characters keep normal wrapping. O(n).
 */
export const numberRuns = (text: string, max = 12): { text: string; whole: boolean }[] => {
  const runs: { text: string; whole: boolean }[] = [];
  let last = 0;
  for (const match of text.matchAll(/\S*(?:\d|[가-힣]·[A-Za-z])\S*/g)) {
    if (match[0].length > max) continue;
    if (match.index! > last) runs.push({ text: text.slice(last, match.index), whole: false });
    runs.push({ text: match[0], whole: true });
    last = match.index! + match[0].length;
  }
  if (last < text.length) runs.push({ text: text.slice(last), whole: false });
  return runs;
};
/** Typographic marks that change line breaking only; text comparisons drop them. */
export const INVISIBLE_MARKS = /\u00AD/g;
