// Draws the link preview (public/images/og.jpg). Run `pnpm og` after changing the portrait or site.json's card.
// 2:1 is KakaoTalk's own ratio, where it is shown about 256px wide with the page's title (name and role) right below: so the card
// repeats neither, and its smallest words are sized to be read there.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';

const out = process.argv[2] ?? 'public/images/og.jpg';
const { card } = JSON.parse(readFileSync('src/data/site.json', 'utf8'));
const data = (path, type) => `data:${type};base64,${readFileSync(path).toString('base64')}`;
const lead = card.lead.join('<br>').replace(card.underline, `<u>${card.underline}</u>`);

const html = `<!doctype html><meta charset="utf-8"><style>
@font-face { font-family: P; font-weight: 45 920; src: url(${data('node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2', 'font/woff2')}); }
* { box-sizing: border-box; margin: 0; }
body { position: relative; width: 1200px; height: 600px; overflow: hidden; background: #eeebe4; color: #141311; font-family: P; }
/* Multiplied into the paper, the studio grey takes the page's warmth and the two halves read as one sheet. */
img { position: absolute; left: 0; top: 0; width: 420px; height: 600px; object-fit: cover; object-position: 50% 12%; mix-blend-mode: multiply; filter: brightness(1.12) contrast(1.02); }
main { position: absolute; left: 480px; right: 56px; top: 0; bottom: 0; display: flex; flex-direction: column; justify-content: center; gap: 36px; }
/* One size, two weights: the lead stays quiet so the promise is what remains. The portrait's eyes meet the first line. */
h1 { width: max-content; margin-left: -4px; font-size: 85px; font-weight: 340; line-height: 1.2; letter-spacing: -.05em; white-space: nowrap; }
h1 b { font-weight: 720; }
h1 u { text-decoration: none; background: linear-gradient(#ff4d17, #ff4d17) 0 95% / calc(100% - .05em) 10px no-repeat; }
p { font-size: 39px; font-weight: 480; line-height: 1.36; letter-spacing: -.035em; color: #4b4740; word-break: keep-all; text-wrap: balance; }
p b { display: block; font-weight: 700; color: #141311; }
</style>
<img src="${data('public/images/portfolio/portrait-framed.webp', 'image/webp')}">
<main><h1>${lead}<br><b>${card.promise}</b></h1>
<p><b>${card.work}</b>${card.proof}</p></main>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 600 } });
await page.setContent(html);
await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(image => image.decode())]));
// The card is a fixed picture: words that outgrow its margins must be shortened, not cut.
const right = await page.evaluate(() => Math.max(...[...document.querySelectorAll('p, h1')].map(element => element.getBoundingClientRect().right)));
assert(right <= 1145, `The card's words run ${Math.ceil(right - 1144)}px past the margin`);
await page.screenshot({ path: out, type: 'jpeg', quality: 90 });
await browser.close();
console.log(`Link preview drawn: ${out}`);
