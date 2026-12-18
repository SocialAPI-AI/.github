// node --test tools/page/font.test.mjs
// Needs the fonts build.mjs uses: run `node tools/page/build.mjs` once to fetch the OFL ones.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadFont, textPath } from './font.mjs';

const MONO = fileURLToPath(new URL('.cache/jetbrains-mono-latin-400-normal.woff2', import.meta.url));
const SATOSHI = join(process.env.SOCIALAPI_DIR ?? 'C:/me/projects/SocialAPI', 'landing-page/app/fonts/Satoshi-Medium.woff2');

test('a monospaced line is 0.6 em per character, outlined into closed contours', { skip: !existsSync(MONO) }, () => {
  const font = loadFont(MONO);
  const { d, width, parts } = textPath(font, 'pip install', { size: 10 });
  assert.equal(width, 66); // JetBrains Mono advances 600 of 1000 units
  assert.equal(parts.length, 11);
  assert.equal(parts[3], ''); // the space has no outline
  assert.equal(d.split('M').length - 1, d.split('Z').length - 1);
  assert.match(parts[0], /^M[\d. ]+[LQ]/);
});

test('pair kerning tightens AV in Satoshi', { skip: !existsSync(SATOSHI) }, () => {
  const font = loadFont(SATOSHI);
  const a = textPath(font, 'A', { size: 100 }).width, v = textPath(font, 'V', { size: 100 }).width;
  assert.ok(textPath(font, 'AV', { size: 100 }).width < a + v);
  assert.throws(() => textPath(font, '\u4e00', { size: 10 }), /glyph missing/);
});

test('a file that is not WOFF2 is refused', () => {
  assert.throws(() => loadFont(fileURLToPath(import.meta.url)), /not WOFF2/);
});
