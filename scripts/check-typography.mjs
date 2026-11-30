import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const module = { exports: {} };
const source = ts.transpileModule(readFileSync('src/lib/typography.ts', 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
runInNewContext(`(function(exports, require, module) {${source}\n})`, {})(module.exports, undefined, module);
const { softHyphenate, SOFT_HYPHEN: S } = module.exports;
const show = text => softHyphenate(text).replaceAll(S, '|');

assert.equal(show('MemoIvy'), 'Memo|Ivy');              // camelCase seam
assert.equal(show('md2ebook'), 'md|2|ebook');           // digit seams
assert.equal(show('Transformer'), 'Trans|former');      // vowel seam near the middle
assert.equal(show('Android 출시'), 'An|droid 출시');
assert.equal(show('Vision 구현'), 'Vision 구현');         // under seven letters: untouched
assert.equal(show('웹·Android'), '웹·An|droid');
assert.equal(softHyphenate('').length, 0);
for (const word of ['Transformer', 'Microsoft', 'Android']) assert.equal(softHyphenate(word).replaceAll(S, ''), word);
console.log('typography: soft hyphen seams hold');

const { numberRuns, INVISIBLE_MARKS } = module.exports;
const marked = text => numberRuns(text).map(r => r.whole ? `[${r.text}]` : r.text).join('');
assert.equal(marked('보고 0.98을 냈습니다.'), '보고 [0.98을] 냈습니다.');
assert.equal(marked('RMSE 22.3 → 17.9, R² 0.71'), 'RMSE [22.3] → [17.9,] R² [0.71]');
assert.equal(marked('숫자 없음'), '숫자 없음');
assert.equal(marked('https://example.test/a1b2c3d4'), 'https://example.test/a1b2c3d4');  // long token wraps normally
for (const text of ['', '1', 'a 1 b', ' 12 ']) assert.equal(numberRuns(text).map(r => r.text).join(''), text);
assert.equal(softHyphenate('md2ebook').replace(INVISIBLE_MARKS, ''), 'md2ebook');
console.log('typography: numbers stay whole');
