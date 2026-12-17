// Outlines printable ASCII from a TrueType font into glyphs.json, so build.mjs can
// draw labels as paths without shipping or loading the font.
// Usage: node tools/coverage/make-glyphs.mjs <JetBrainsMono-Regular.ttf> [out.json]
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const [, , fontPath, outPath = fileURLToPath(new URL('glyphs.json', import.meta.url))] = process.argv;
if (!fontPath) {
  console.error('usage: node tools/coverage/make-glyphs.mjs <font.ttf> [out.json]');
  process.exit(1);
}
const buf = readFileSync(fontPath);
const u16 = (o) => buf.readUInt16BE(o);
const i16 = (o) => buf.readInt16BE(o);
const u32 = (o) => buf.readUInt32BE(o);

const tables = {};
for (let i = 0, n = u16(4); i < n; i++) {
  const rec = 12 + i * 16;
  tables[buf.toString('latin1', rec, rec + 4)] = u32(rec + 8);
}
for (const t of ['head', 'hhea', 'hmtx', 'cmap', 'loca', 'glyf', 'maxp']) {
  if (tables[t] === undefined) throw new Error(`font has no ${t} table (TrueType outlines needed)`);
}
const unitsPerEm = u16(tables.head + 18);
const longLoca = i16(tables.head + 50) === 1;
const numGlyphs = u16(tables.maxp + 4);
const numHMetrics = u16(tables.hhea + 34);
const ascender = i16(tables.hhea + 4);
const descender = i16(tables.hhea + 6);

// cmap: Unicode BMP subtable, format 4
let cmap4;
for (let i = 0, n = u16(tables.cmap + 2); i < n; i++) {
  const rec = tables.cmap + 4 + i * 8;
  const off = tables.cmap + u32(rec + 4);
  if (u16(off) === 4 && (u16(rec) === 0 || (u16(rec) === 3 && u16(rec + 2) === 1))) cmap4 = off;
}
if (cmap4 === undefined) throw new Error('font has no format 4 cmap');
function glyphIndex(code) {
  const segX2 = u16(cmap4 + 6);
  const ends = cmap4 + 14;
  const starts = ends + segX2 + 2;
  const deltas = starts + segX2;
  const ranges = deltas + segX2;
  for (let s = 0; s < segX2; s += 2) {
    if (code > u16(ends + s)) continue;
    if (code < u16(starts + s)) return 0;
    const ro = u16(ranges + s);
    if (ro === 0) return (code + i16(deltas + s)) & 0xffff;
    const g = u16(ranges + s + ro + (code - u16(starts + s)) * 2);
    return g === 0 ? 0 : (g + i16(deltas + s)) & 0xffff;
  }
  return 0;
}
const advance = (g) => u16(tables.hmtx + 4 * Math.min(g, numHMetrics - 1));
const loca = (g) => (longLoca ? u32(tables.loca + g * 4) : u16(tables.loca + g * 2) * 2);

// Returns contours as arrays of {x, y, on} in font units.
function contours(g, dx = 0, dy = 0) {
  if (g >= numGlyphs) return [];
  const start = loca(g);
  if (loca(g + 1) === start) return [];
  const o = tables.glyf + start;
  const n = i16(o);
  if (n < 0) {
    const out = [];
    let p = o + 10;
    for (;;) {
      const flags = u16(p);
      const child = u16(p + 2);
      p += 4;
      let ax, ay;
      if (flags & 1) { ax = i16(p); ay = i16(p + 2); p += 4; } else { ax = buf.readInt8(p); ay = buf.readInt8(p + 1); p += 2; }
      if (!(flags & 2)) throw new Error(`glyph ${g}: point-matched composite not supported`);
      if (flags & 0xc8) throw new Error(`glyph ${g}: scaled composite not supported`);
      out.push(...contours(child, dx + ax, dy + ay));
      if (!(flags & 0x20)) return out;
    }
  }
  const endPts = [];
  for (let i = 0; i < n; i++) endPts.push(u16(o + 10 + i * 2));
  const count = n ? endPts[n - 1] + 1 : 0;
  let p = o + 10 + n * 2;
  p += 2 + u16(p);
  const flags = [];
  while (flags.length < count) {
    const f = buf[p++];
    flags.push(f);
    if (f & 8) for (let r = buf[p++]; r > 0; r--) flags.push(f);
  }
  const read = (short, same) => {
    let v = 0;
    const vals = [];
    for (const f of flags) {
      if (f & short) { const d = buf[p++]; v += f & same ? d : -d; } else if (!(f & same)) { v += i16(p); p += 2; }
      vals.push(v);
    }
    return vals;
  };
  const xs = read(2, 16);
  const ys = read(4, 32);
  const out = [];
  let first = 0;
  for (const end of endPts) {
    const c = [];
    for (let i = first; i <= end; i++) c.push({ x: xs[i] + dx, y: ys[i] + dy, on: (flags[i] & 1) === 1 });
    out.push(c);
    first = end + 1;
  }
  return out;
}

// Quadratic contours to an SVG path with y pointing down, in font units.
function toPath(cs) {
  const r = (v) => Math.round(v * 2) / 2;
  const pt = (q) => `${r(q.x)} ${r(-q.y)}`;
  let d = '';
  for (const c of cs) {
    if (c.length === 0) continue;
    const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, on: true });
    let startIdx = c.findIndex((q) => q.on);
    let pts;
    if (startIdx === -1) { pts = [mid(c[0], c[1]), ...c.slice(1), c[0]]; } else { pts = [...c.slice(startIdx), ...c.slice(0, startIdx)]; }
    d += `M${pt(pts[0])}`;
    for (let i = 1; i <= pts.length; i++) {
      const q = pts[i % pts.length];
      if (q.on) { d += `L${pt(q)}`; continue; }
      const next = pts[(i + 1) % pts.length];
      const end = next.on ? next : mid(q, next);
      d += `Q${pt(q)} ${pt(end)}`;
      if (next.on) i++;
    }
    d += 'Z';
  }
  return d;
}

const glyphs = {};
// Printable ASCII, plus β for the Beta mark.
for (const code of [...Array(95).keys()].map((i) => i + 0x20).concat(0x3b2)) {
  const g = glyphIndex(code);
  if (g === 0) throw new Error(`font has no glyph for ${String.fromCharCode(code)}`);
  glyphs[String.fromCharCode(code)] = { a: advance(g), d: toPath(contours(g)) };
}
writeFileSync(outPath, JSON.stringify({ unitsPerEm, ascender, descender, glyphs }, null, 0) + '\n');
console.log(`wrote ${Object.keys(glyphs).length} glyphs to ${outPath}`);
