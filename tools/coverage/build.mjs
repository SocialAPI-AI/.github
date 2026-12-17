// Draws profile/assets/coverage/coverage-{light,dark}.svg from the platform
// tables in the public docs (platforms/overview.mdx).
// Usage: node tools/coverage/build.mjs [--source <file>] [--out <dir>]
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SOURCE_URL = 'https://raw.githubusercontent.com/SocialAPI-AI/docs/main/platforms/overview.mdx';
const here = (p) => fileURLToPath(new URL(p, import.meta.url));

// Chart rows: label, name in the docs tables, mark file in marks/.
const ROWS = [
  ['Instagram', 'Instagram', 'instagram'],
  ['Facebook', 'Facebook', 'facebook'],
  ['Threads', 'Threads', 'threads'],
  ['TikTok', 'TikTok', 'tiktok'],
  ['YouTube', 'YouTube', 'youtube'],
  ['X', 'X / Twitter', 'x'],
  ['Bluesky', 'Bluesky', 'bluesky'],
  ['Pinterest', 'Pinterest', 'pinterest'],
  ['LinkedIn', 'LinkedIn', 'linkedin'],
  ['Telegram', 'Telegram', 'telegram'],
  ['WhatsApp', 'WhatsApp', 'whatsapp'],
  ['Google Business Profile', 'Google Business Profile', 'google-business'],
  ['Zalo', 'Zalo', 'zalo'],
];
// Chart columns: label, docs section, docs column, group (a rule separates groups).
const COLUMNS = [
  ['Publish', 'Publishing', 'Publish'],
  ['Schedule', 'Publishing', 'Schedule'],
  ['Comments', 'Inbox', 'Comments'],
  ['Reply', 'Inbox', 'Reply'],
  ['DMs', 'Inbox', 'DMs'],
  ['Mentions', 'Inbox', 'Mentions'],
  ['Reviews', 'Inbox', 'Reviews'],
  ['Analytics', 'Analytics', 'Post insights'],
  ['Automations', 'Automations', 'Comment trigger'],
];
const SECTIONS = ['Inbox', 'Automations', 'Publishing', 'Analytics'];
const VALUES = ['Yes', 'Partial', 'Conditional', 'Beta', 'No'];
const FOOTNOTE = [
  'Also App Store Connect reviews, and Meta, Google and TikTok Ads in beta.',
  'Details: docs.social-api.ai/platforms/overview',
];

const THEMES = {
  light: { ink: '#171717', muted: '#737373', line: '#e5e5e5', dash: '#d4d4d4', green: '#22c55e' },
  dark: { ink: '#f0f6fc', muted: '#9198a1', line: '#3d444d', dash: '#3d444d', green: '#4ade80' },
};

const splitRow = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());

// Reads the four feature tables and returns { rowLabel: { columnLabel: value } }.
// Throws one Error naming every problem found.
export function readCoverage(text) {
  const lines = text.split(/\r?\n/);
  const problems = [];
  const tables = {};
  for (const section of SECTIONS) {
    const start = lines.findIndex((l) => l.trim() === `## ${section}`);
    if (start === -1) { problems.push(`section "## ${section}" is missing`); continue; }
    let i = start + 1;
    while (i < lines.length && !lines[i].startsWith('## ') && !lines[i].startsWith('| Platform |')) i++;
    if (i >= lines.length || !lines[i].startsWith('| Platform |')) { problems.push(`section "## ${section}" has no table starting "| Platform |"`); continue; }
    const header = splitRow(lines[i]);
    const rows = {};
    for (i += 2; i < lines.length && lines[i].startsWith('|'); i++) {
      const cells = splitRow(lines[i]);
      const name = cells[0].replace(/^\[([^\]]+)\]\(.*\)$/, '$1');
      if (cells.length !== header.length) problems.push(`${section}: row "${name}" has ${cells.length} cells, the header has ${header.length}`);
      cells.slice(1).forEach((v, c) => {
        if (!VALUES.includes(v)) problems.push(`${section}: ${name} / ${header[c + 1] ?? `column ${c + 2}`} holds "${v}", expected one of ${VALUES.join(', ')}`);
      });
      rows[name] = Object.fromEntries(header.slice(1).map((h, c) => [h, cells[c + 1]]));
    }
    tables[section] = { header, rows };
  }
  const coverage = {};
  for (const [label, docsName] of ROWS) {
    coverage[label] = {};
    for (const [colLabel, section, column] of COLUMNS) {
      const table = tables[section];
      if (!table) continue;
      if (!table.header.includes(column)) continue;
      const row = table.rows[docsName];
      if (row) coverage[label][colLabel] = row[column];
    }
  }
  for (const [, section, column] of COLUMNS) {
    const t = tables[section];
    if (t && !t.header.includes(column)) problems.push(`${section}: column "${column}" is missing`);
  }
  for (const [, docsName] of ROWS) {
    for (const section of SECTIONS) {
      if (tables[section] && !tables[section].rows[docsName]) problems.push(`${section}: row "${docsName}" is missing`);
    }
  }
  if (problems.length) throw new Error([...new Set(problems)].join('\n'));
  return coverage;
}

// --- drawing ---

const font = JSON.parse(readFileSync(here('glyphs.json'), 'utf8'));
const marks = Object.fromEntries(
  readdirSync(here('marks')).sort().map((f) => [f.replace(/\.svg$/, ''), readFileSync(here(`marks/${f}`), 'utf8')]),
);

const num = (v) => String(Math.round(v * 100) / 100);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const textWidth = (s, size) => [...s].reduce((w, ch) => w + glyph(ch).a, 0) * (size / font.unitsPerEm);
function glyph(ch) {
  const g = font.glyphs[ch];
  if (!g) throw new Error(`no outline for "${ch}" in glyphs.json`);
  return g;
}

// Text as glyph outlines, one <use> per glyph; anchor is start, middle or end.
function text(used, s, x, y, size, fill, anchor = 'start') {
  const k = size / font.unitsPerEm;
  let pen = anchor === 'start' ? x : x - textWidth(s, size) / (anchor === 'middle' ? 2 : 1);
  let out = '';
  for (const ch of s) {
    const g = glyph(ch);
    if (g.d) {
      used.add(ch);
      out += `<use href="#g${ch.codePointAt(0)}" transform="translate(${num(pen)} ${num(y)}) scale(${k})"/>`;
    }
    pen += g.a * k;
  }
  return `<g fill="${fill}">${out}</g>`;
}

// A platform mark from marks/, fitted to a box h high and at most maxW wide.
function mark(file, x, cy, h, maxW, fill) {
  const src = marks[file];
  if (!src) throw new Error(`no mark ${file}.svg in tools/coverage/marks`);
  const [vx, vy, vw, vh] = src.match(/viewBox="([^"]+)"/)[1].split(/[\s,]+/).map(Number);
  const w = Math.min(maxW, (vw / vh) * h);
  const inner = src.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  return `<svg x="${num(x)}" y="${num(cy - h / 2)}" width="${num(w)}" height="${h}" viewBox="${vx} ${vy} ${vw} ${vh}" preserveAspectRatio="xMinYMid meet" overflow="visible" fill="${fill}">${inner}</svg>`;
}

const W = 846;
const PAD = 20;
const HEAD = 44;
const ROW = 36;
const NAME_SIZE = 12;
const LABEL_SIZE = 12;
const MARK_BOX = 20;
const RIGHT = 8;

export function renderChart(coverage, themeName) {
  const t = THEMES[themeName];
  const used = new Set();
  const nameX = PAD + MARK_BOX + 10;
  const gridX = Math.ceil(nameX + Math.max(...ROWS.map(([l]) => textWidth(l, NAME_SIZE))) + 14);

  // Columns as wide as their label (at least 32, room for any mark), sharing what is left.
  const base = COLUMNS.map(([l]) => Math.max(32, textWidth(l, LABEL_SIZE)));
  const spare = (W - RIGHT - gridX - base.reduce((a, b) => a + b, 0)) / COLUMNS.length;
  if (spare < 10) throw new Error('column labels do not fit in 846 px');
  const edges = [gridX];
  base.forEach((b) => edges.push(edges[edges.length - 1] + b + spare));
  const cx = base.map((_, i) => (edges[i] + edges[i + 1]) / 2);

  const frameH = HEAD + ROWS.length * ROW;
  const legendY = frameH + 32.5;
  const foot1 = legendY + 36;
  const foot2 = foot1 + 20;
  const H = Math.ceil(foot2 + 8);

  const parts = [];
  // Frame and rules.
  parts.push(`<rect x="0.5" y="0.5" width="${W - 1}" height="${frameH}" rx="12" fill="none" stroke="${t.line}"/>`);
  const rules = [];
  for (let r = 0; r < ROWS.length; r++) rules.push(`M1 ${HEAD + r * ROW + 0.5}H${W - 1}`);
  COLUMNS.forEach(([, section], i) => {
    if (i === 0 || section !== COLUMNS[i - 1][1]) rules.push(`M${Math.round(edges[i]) + 0.5} 1V${frameH}`);
  });
  parts.push(`<path d="${rules.join('')}" stroke="${t.line}" fill="none"/>`);

  // Column labels.
  COLUMNS.forEach(([label], i) => parts.push(text(used, label, cx[i], HEAD / 2 + 4.5, LABEL_SIZE, t.muted, 'middle')));

  // Rows.
  ROWS.forEach(([label, , file], r) => {
    const cy = HEAD + r * ROW + ROW / 2 + 0.5;
    parts.push(mark(file, PAD, cy, 16, MARK_BOX, t.ink));
    parts.push(text(used, label, nameX, cy + 4.5, NAME_SIZE, t.ink));
    COLUMNS.forEach(([col], i) => {
      const v = coverage[label][col];
      parts.push(`<use href="#mark-${v.toLowerCase()}" x="${num(cx[i])}" y="${num(cy)}" data-cell="${esc(label)}/${esc(col)}"/>`);
    });
  });

  // Legend: mark then value name.
  let lx = PAD + 6;
  for (const v of VALUES) {
    parts.push(`<use href="#mark-${v.toLowerCase()}" x="${num(lx + (v === 'Beta' ? 5 : 0))}" y="${legendY}"/>`);
    lx += v === 'Beta' ? 22 : 14;
    parts.push(text(used, v, lx, legendY + 4.5, LABEL_SIZE, t.muted));
    lx += textWidth(v, LABEL_SIZE) + 28;
  }

  // Footnote.
  parts.push(text(used, FOOTNOTE[0], PAD, foot1, LABEL_SIZE, t.muted));
  parts.push(text(used, FOOTNOTE[1], PAD, foot2, LABEL_SIZE, t.muted));

  const betaGlyph = text(used, '\u03b2', 1, 4.5, LABEL_SIZE, t.muted);
  const glyphDefs = [...used].sort().map((ch) => `<path id="g${ch.codePointAt(0)}" d="${glyph(ch).d}"/>`).join('');
  const markDefs = [
    `<circle id="mark-yes" r="5.5" fill="${t.green}"/>`,
    `<g id="mark-partial"><circle r="5" fill="none" stroke="${t.green}" stroke-width="1.5"/><path d="M0 -5A5 5 0 0 0 0 5Z" fill="${t.green}"/></g>`,
    `<circle id="mark-conditional" r="5" fill="none" stroke="${t.green}" stroke-width="1.5"/>`,
    `<g id="mark-beta"><circle cx="-5" r="3" fill="${t.green}"/>${betaGlyph}</g>`,
    `<path id="mark-no" d="M-5 0H5" stroke="${t.dash}"/>`,
  ].join('');

  const summary = ROWS.map(([label]) => `${label}: ${COLUMNS.map(([c]) => `${c} ${coverage[label][c]}`).join(', ')}.`).join(' ');
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="title desc">`,
    `<title id="title">What each of the 13 platforms supports</title>`,
    `<desc id="desc">${esc(summary)} ${esc(FOOTNOTE.join(' '))}</desc>`,
    `<defs>${glyphDefs}${markDefs}</defs>`,
    ...parts,
    '</svg>',
    '',
  ].join('\n');
}

async function main(argv) {
  const arg = (name) => {
    const i = argv.indexOf(name);
    if (i === -1) return undefined;
    if (!argv[i + 1]) throw new Error(`${name} needs a value`);
    return argv[i + 1];
  };
  const source = arg('--source');
  const out = arg('--out') ?? here('../../profile/assets/coverage');
  let text;
  if (source) {
    text = readFileSync(source, 'utf8');
  } else {
    const res = await fetch(SOURCE_URL);
    if (!res.ok) throw new Error(`fetching ${SOURCE_URL} returned HTTP ${res.status}`);
    text = await res.text();
  }
  const coverage = readCoverage(text);
  // Draw both before writing either, so a failure leaves both files as they were.
  const files = { 'coverage-light.svg': renderChart(coverage, 'light'), 'coverage-dark.svg': renderChart(coverage, 'dark') };
  mkdirSync(out, { recursive: true });
  for (const [name, svg] of Object.entries(files)) writeFileSync(join(out, name), svg);
  console.log(`wrote ${Object.keys(files).map((f) => join(out, f)).join(' and ')}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((err) => {
    console.error(`coverage: cannot draw the chart, nothing was written.\n${err.message}`);
    process.exit(1);
  });
}
