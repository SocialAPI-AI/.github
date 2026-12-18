import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const build = fileURLToPath(new URL('build.mjs', import.meta.url));
const fixture = fileURLToPath(new URL('fixtures/overview.mdx', import.meta.url));
const fixtureText = readFileSync(fixture, 'utf8');

const run = (source, out) =>
  spawnSync(process.execPath, [build, '--source', source, '--out', out], { encoding: 'utf8' });

const tmp = () => mkdtempSync(join(tmpdir(), 'coverage-'));

function buildFixture() {
  const out = tmp();
  execFileSync(process.execPath, [build, '--source', fixture, '--out', out]);
  return {
    light: readFileSync(join(out, 'coverage-light.svg'), 'utf8'),
    dark: readFileSync(join(out, 'coverage-dark.svg'), 'utf8'),
  };
}

// The value drawn in a cell, read from the mark the SVG uses there.
function drawn(svg, platform, column) {
  const m = svg.match(new RegExp(`<use href="#mark-([a-z]+)"[^>]*data-cell="${platform}/${column}"`));
  assert.ok(m, `no mark for ${platform}/${column}`);
  return m[1];
}

test('draws known cells from the docs table', () => {
  const { light, dark } = buildFixture();
  for (const svg of [light, dark]) {
    assert.equal(drawn(svg, 'Instagram', 'DMs'), 'yes');
    assert.equal(drawn(svg, 'Pinterest', 'Comments'), 'no');
    assert.equal(drawn(svg, 'LinkedIn', 'Comments'), 'conditional');
    assert.equal(drawn(svg, 'Bluesky', 'DMs'), 'partial');
    assert.equal(drawn(svg, 'Instagram', 'Automations'), 'yes');
    assert.equal(drawn(svg, 'Threads', 'Automations'), 'no');
    assert.equal(drawn(svg, 'X', 'DMs'), 'yes');
    assert.equal(drawn(svg, 'Google Business Profile', 'Reviews'), 'yes');
  }
});

test('draws 13 rows by 9 columns, in a viewBox 846 wide and at most 640 high', () => {
  const { light } = buildFixture();
  assert.equal((light.match(/data-cell="/g) || []).length, 13 * 9);
  const [, w, h] = light.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/);
  assert.equal(Number(w), 846);
  assert.ok(Number(h) <= 640);
});

test('is self-contained: no script, animation, text element or remote reference', () => {
  for (const svg of Object.values(buildFixture())) {
    assert.ok(Buffer.byteLength(svg) <= 300 * 1024);
    assert.doesNotMatch(svg, /<script|<animate|<set[\s>]|<text[\s>]|@import/);
    const urls = svg.match(/https?:\/\/[^"'\s)]+/g) || [];
    assert.deepEqual([...new Set(urls)], ['http://www.w3.org/2000/svg']);
  }
});

test('two runs on the same input give identical bytes', () => {
  const a = buildFixture();
  const b = buildFixture();
  assert.equal(a.light, b.light);
  assert.equal(a.dark, b.dark);
});

function assertRefused(mutated, expected) {
  const dir = tmp();
  const source = join(dir, 'overview.mdx');
  writeFileSync(source, mutated);
  const out = tmp();
  writeFileSync(join(out, 'coverage-light.svg'), 'before');
  const r = run(source, out);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, expected);
  assert.equal(readFileSync(join(out, 'coverage-light.svg'), 'utf8'), 'before');
  assert.equal(existsSync(join(out, 'coverage-dark.svg')), false);
}

test('refuses a table missing a platform row', () => {
  const mutated = fixtureText.replace(/^\| \[Zalo\]\(\/platforms\/zalo\) \|.*\n/m, '');
  assert.notEqual(mutated, fixtureText);
  assertRefused(mutated, /Zalo/);
});

test('refuses a table missing a column', () => {
  const mutated = fixtureText.replace('| Platform | Comment trigger |', '| Platform | Comment start |');
  assert.notEqual(mutated, fixtureText);
  assertRefused(mutated, /Comment trigger/);
});

test('refuses a missing section', () => {
  const mutated = fixtureText.replace('## Analytics', '## Stats');
  assertRefused(mutated, /Analytics/);
});

test('refuses a row with a cell missing', () => {
  const mutated = fixtureText.replace(/^(\| \[Zalo\]\(\/platforms\/zalo\) \| No \| No \| No \| No \|.*) No \|$/m, '$1');
  assert.notEqual(mutated, fixtureText);
  assertRefused(mutated, /Zalo.*cells/);
});

test('refuses an unknown cell value', () => {
  const mutated = fixtureText.replace('| [Bluesky](/platforms/bluesky) | Yes |', '| [Bluesky](/platforms/bluesky) | Maybe |');
  assert.notEqual(mutated, fixtureText);
  assertRefused(mutated, /Maybe/);
});
