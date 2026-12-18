// Checks the committed page against its rules: node --test tools/page/page.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const ASSETS = join(ROOT, 'profile/assets/page');
const README = readFileSync(join(ROOT, 'profile/README.md'), 'utf8');
const svgs = readdirSync(ASSETS).filter((f) => f.endsWith('.svg'));

// Without a parser in the standard library: every tag must open and close in order.
function assertWellFormed(xml, name) {
  const body = xml.replace(/<!--[\s\S]*?-->/g, '').replace(/<\?xml[^>]*\?>/, '');
  const stack = [];
  for (const [, close, name_, selfClose] of body.matchAll(/<(\/?)([A-Za-z][\w:.-]*)(?:\s[^<>]*?)?(\/?)>/g)) {
    if (close) assert.equal(stack.pop(), name_, `${name}: </${name_}> closes the wrong element`);
    else if (!selfClose) stack.push(name_);
  }
  assert.deepEqual(stack, [], `${name}: unclosed elements`);
  assert.doesNotMatch(body.replace(/<[^>]*>/g, ''), /[<>]/, `${name}: stray angle bracket`);
  assert.doesNotMatch(body, /&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);)/i, `${name}: bad entity`);
}

test('there is a banner and a card pair for every item, in the order of the grid', () => {
  const cards = ['python', 'go', 'typescript', 'dotnet', 'java', 'rust', 'cli', 'agent', 'n8n'];
  assert.deepEqual([...README.matchAll(/card-(\w+)-light\.svg/g)].map((m) => m[1]), cards);
  const files = ['banner', ...cards.map((c) => `card-${c}`)].flatMap((n) => [`${n}-dark.svg`, `${n}-light.svg`]);
  assert.deepEqual([...svgs].sort(), files.sort());
});

test('the build stops and says what to set when the brand files are missing', () => {
  const { BRAND_DIR, ...env } = process.env;
  for (const extra of [{}, { BRAND_DIR: ASSETS }]) {
    const { status, stderr } = spawnSync(process.execPath, [join(ROOT, 'tools/page/build.mjs')], { env: { ...env, ...extra }, encoding: 'utf8' });
    assert.equal(status, 1);
    assert.match(stderr, /^Set BRAND_DIR to /);
  }
});

for (const f of svgs) {
  test(`${f} follows the SVG rules`, () => {
    const xml = readFileSync(join(ASSETS, f), 'utf8');
    assertWellFormed(xml, f);
    assert.ok(statSync(join(ASSETS, f)).size <= 300 * 1024, 'over 300 KB');
    assert.match(xml, /^<svg [^>]*viewBox="0 0 \d+ \d+"/);
    assert.doesNotMatch(xml, /<script|<animate|<animateTransform|<set[\s>]|<text[\s>]|<foreignObject|@import|@font-face/i);
    const urls = [...xml.matchAll(/https?:\/\/[^\s"')]+/g)].map((m) => m[0]);
    assert.deepEqual(urls.filter((u) => u !== 'http://www.w3.org/2000/svg' && u !== 'http://www.w3.org/1999/xlink'), []);
  });
}

test('the banner is 846 wide and stops moving for reduced motion', () => {
  for (const theme of ['light', 'dark']) {
    const xml = readFileSync(join(ASSETS, `banner-${theme}.svg`), 'utf8');
    assert.match(xml, /viewBox="0 0 846 /);
    assert.match(xml, /@keyframes/);
    assert.match(xml, /@media \(prefers-reduced-motion:reduce\)\{[^}]*animation:none/);
    const cycles = [...xml.matchAll(/animation:\w+ (\d+(?:\.\d+)?)s/g), ...xml.matchAll(/animation:ring (\d+)s/g)].map((m) => +m[1]);
    assert.ok(cycles.length > 0 && cycles.every((s) => s >= 6 && s <= 10), `cycles ${cycles}`);
  }
});

test('the README embeds the coverage chart with its link and alt text', () => {
  assert.ok(README.includes('<a href="https://docs.social-api.ai/platforms/overview"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/coverage/coverage-dark.svg"><img src="./assets/coverage/coverage-light.svg" alt="What each of the 13 platforms supports: publishing, scheduling, comments, replies, DMs, mentions, reviews, analytics and automations" width="846"></picture></a>'));
});

test('every other image exists and every img has alt text', () => {
  const paths = [...README.matchAll(/(?:src|srcset)="(\.\/[^"]+)"/g)].map((m) => m[1]).filter((p) => !p.includes('/coverage/'));
  assert.ok(paths.length >= 20);
  for (const p of paths) assert.ok(existsSync(join(ROOT, 'profile', p)), `${p} is missing`);
  for (const [img] of README.matchAll(/<img\b[^>]*>/g)) assert.match(img, /\salt="[^"]+"/, img);
});

test('the picture elements never combine a width query with the colour query', () => {
  for (const [m] of README.matchAll(/media="[^"]*"/g)) assert.equal(m, 'media="(prefers-color-scheme: dark)"');
});

test('the page keeps the writing rules', () => {
  const banned = [/·/, /—/, /\bseamless/i, /game-changer/i, /shields\.io/i, /x\.com/i, /twitter\.com/i];
  for (const re of banned) assert.doesNotMatch(README, re);
  assert.doesNotMatch(README.replaceAll('SOCAPI_KEY', ''), /SocAPI/i);
  // Figures in prose: only 13 (90+ is allowed but unused). Code blocks, attributes and URLs are not prose.
  const prose = README.replace(/```[\s\S]*?```/g, '').replace(/`[^`]*`/g, '').replace(/<[^>]*>/g, '').replace(/\([^)]*\)/g, '').replace(/n8n/g, '');
  for (const [n] of prose.matchAll(/\d+\+?/g)) assert.ok(['13', '90+'].includes(n), `figure ${n} in prose`);
});

test('the page names only public repos of the organization', () => {
  const open = ['docs', 'socialapi-python', 'socialapi-go', 'socialapi-typescript', 'socialapi-dotnet', 'socialapi-java',
    'socialapi-rust', 'socialapi-cli', 'socialapi-agent', 'n8n-nodes-socialapi'];
  const named = [...README.matchAll(/SocialAPI-AI\/([\w.-]+)/gi)].map((m) => m[1]);
  assert.deepEqual(named.filter((repo) => !open.includes(repo)), []);
});

test('install commands and Coming soon tags match the plan', () => {
  const row = (label) => README.split('\n').find((l) => l.startsWith(`| [${label}]`));
  const expect = {
    Python: ['`pip install socialapi`', false],
    Go: ['`go get github.com/SocialAPI-AI/socialapi-go`', false],
    TypeScript: ['`npm install socialapi`', true],
    '.NET': ['`dotnet add package SocialAPI.Sdk`', true],
    Java: [null, true],
    Rust: [null, true],
    CLI: ['`npm install -g socialapi-cli`', false],
    'Agent skills and plugin': ['`npx skills add SocialAPI-AI/socialapi-agent`', false],
    'n8n node': ['`n8n-nodes-socialapi`', false],
  };
  for (const [label, [cmd, soon]] of Object.entries(expect)) {
    const r = row(label);
    assert.ok(r, `no table row for ${label}`);
    if (cmd) assert.ok(r.includes(cmd), `${label}: ${r}`);
    else assert.doesNotMatch(r, /`/);
    assert.equal(r.includes('Coming soon'), soon, `${label}: ${r}`);
  }
});
