// Minimal WOFF2 / TrueType reader: enough to turn a line of text into SVG path data.
// Reads cmap (format 4), hmtx, glyf (WOFF2-transformed or plain) and GPOS pair kerning.
import { readFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';

const KNOWN_TAGS = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];

class Reader {
  constructor(buf, pos = 0) { this.b = buf; this.p = pos; }
  u8() { return this.b[this.p++]; }
  i8() { const v = this.b.readInt8(this.p); this.p += 1; return v; }
  u16() { const v = this.b.readUInt16BE(this.p); this.p += 2; return v; }
  i16() { const v = this.b.readInt16BE(this.p); this.p += 2; return v; }
  u32() { const v = this.b.readUInt32BE(this.p); this.p += 4; return v; }
  base128() {
    let v = 0;
    for (let i = 0; i < 5; i++) {
      const c = this.u8();
      v = v * 128 + (c & 0x7f);
      if (!(c & 0x80)) return v;
    }
    throw new Error('bad UIntBase128');
  }
  u255() {
    const c = this.u8();
    if (c === 253) return this.u16();
    if (c === 255) return this.u8() + 253;
    if (c === 254) return this.u8() + 506;
    return c;
  }
}

function readWoff2Tables(buf) {
  const r = new Reader(buf);
  if (r.u32() !== 0x774f4632) throw new Error('not WOFF2');
  r.p = 12;
  const numTables = r.u16();
  r.p = 20;
  const compressedSize = r.u32();
  r.p = 48;
  const dir = [];
  for (let i = 0; i < numTables; i++) {
    const flags = r.u8();
    const tag = (flags & 63) === 63 ? buf.toString('latin1', r.p, (r.p += 4)) : KNOWN_TAGS[flags & 63];
    const version = flags >> 6;
    const origLength = r.base128();
    const transformed = (tag === 'glyf' || tag === 'loca') ? version === 0 : version !== 0;
    const length = transformed ? r.base128() : origLength;
    dir.push({ tag, length, transformed });
  }
  const data = brotliDecompressSync(buf.subarray(r.p, r.p + compressedSize));
  const tables = {};
  let off = 0;
  for (const t of dir) {
    tables[t.tag] = { data: data.subarray(off, off + t.length), transformed: t.transformed };
    off += t.length;
  }
  return tables;
}

function readSfntTables(buf) {
  const r = new Reader(buf, 4);
  const n = r.u16();
  const tables = {};
  for (let i = 0; i < n; i++) {
    const p = 12 + i * 16;
    const tag = buf.toString('latin1', p, p + 4);
    const off = buf.readUInt32BE(p + 8), len = buf.readUInt32BE(p + 12);
    tables[tag] = { data: buf.subarray(off, off + len), transformed: false };
  }
  return tables;
}

// WOFF2 point triplet decoding (spec section 5.2).
function triplet(flag, r) {
  const sign = (f, v) => (f & 1 ? v : -v);
  if (flag < 10) return [0, sign(flag, ((flag & 14) << 7) + r.u8())];
  if (flag < 20) return [sign(flag, (((flag - 10) & 14) << 7) + r.u8()), 0];
  if (flag < 84) {
    const b0 = flag - 20, b1 = r.u8();
    return [sign(flag, 1 + (b0 & 0x30) + (b1 >> 4)), sign(flag >> 1, 1 + ((b0 & 0x0c) << 2) + (b1 & 0x0f))];
  }
  if (flag < 120) {
    const b0 = flag - 84, b1 = r.u8(), b2 = r.u8();
    return [sign(flag, 1 + (Math.floor(b0 / 12) << 8) + b1), sign(flag >> 1, 1 + (((b0 % 12) >> 2) << 8) + b2)];
  }
  if (flag < 124) {
    const b1 = r.u8(), b2 = r.u8(), b3 = r.u8();
    return [sign(flag, (b1 << 4) + (b2 >> 4)), sign(flag >> 1, ((b2 & 0x0f) << 8) + b3)];
  }
  const b1 = r.u8(), b2 = r.u8(), b3 = r.u8(), b4 = r.u8();
  return [sign(flag, (b1 << 8) + b2), sign(flag >> 1, (b3 << 8) + b4)];
}

function readComposite(r) {
  const comps = [];
  let more = true, hasInstr = false;
  while (more) {
    const flags = r.u16(), glyph = r.u16();
    let dx, dy;
    if (flags & 1) { dx = r.i16(); dy = r.i16(); } else { dx = r.i8(); dy = r.i8(); }
    let a = 1, b = 0, c = 0, d = 1;
    const f2 = () => r.i16() / 16384;
    if (flags & 0x8) { a = d = f2(); }
    else if (flags & 0x40) { a = f2(); d = f2(); }
    else if (flags & 0x80) { a = f2(); b = f2(); c = f2(); d = f2(); }
    if (!(flags & 2)) throw new Error('point-matched components not supported');
    comps.push({ glyph, m: [a, b, c, d, dx, dy] });
    more = !!(flags & 0x20);
    hasInstr ||= !!(flags & 0x100);
  }
  return { comps, hasInstr };
}

// Returns glyphs[i] = { contours: [[{x,y,on}]] } or { comps }.
function decodeTransformedGlyf(data) {
  const r = new Reader(data);
  r.u32(); const numGlyphs = r.u16(); r.u16(); // reserved and optionFlags, then indexFormat
  const sizes = Array.from({ length: 7 }, () => r.u32());
  const streams = [];
  let p = r.p;
  for (const s of sizes) { streams.push(new Reader(data, p)); p += s; }
  const [nContour, nPoints, flagS, glyphS, compS] = streams;
  const glyphs = [];
  for (let g = 0; g < numGlyphs; g++) {
    const n = nContour.i16();
    if (n === 0) { glyphs.push({ contours: [] }); continue; }
    if (n < 0) {
      const { comps, hasInstr } = readComposite(compS);
      if (hasInstr) glyphS.u255(); // instruction bytes live in another stream; we skip them
      glyphs.push({ comps });
      continue;
    }
    const counts = Array.from({ length: n }, () => nPoints.u255());
    const contours = [];
    let x = 0, y = 0;
    for (const count of counts) {
      const pts = [];
      for (let i = 0; i < count; i++) {
        const raw = flagS.u8();
        const [dx, dy] = triplet(raw & 0x7f, glyphS);
        x += dx; y += dy;
        pts.push({ x, y, on: !(raw >> 7) });
      }
      contours.push(pts);
    }
    glyphS.u255();
    glyphs.push({ contours });
  }
  return glyphs;
}

function decodePlainGlyf(glyf, loca, numGlyphs, longLoca) {
  const lr = new Reader(loca);
  const offs = Array.from({ length: numGlyphs + 1 }, () => (longLoca ? lr.u32() : lr.u16() * 2));
  const glyphs = [];
  for (let g = 0; g < numGlyphs; g++) {
    if (offs[g] === offs[g + 1]) { glyphs.push({ contours: [] }); continue; }
    const r = new Reader(glyf, offs[g]);
    const n = r.i16(); r.p += 8;
    if (n < 0) { glyphs.push({ comps: readComposite(r).comps }); continue; }
    const ends = Array.from({ length: n }, () => r.u16());
    r.p += r.u16();
    const total = ends[n - 1] + 1;
    const flags = [];
    while (flags.length < total) {
      const f = r.u8(); flags.push(f);
      if (f & 8) for (let k = r.u8(); k > 0; k--) flags.push(f);
    }
    const coord = (short, same) => {
      const out = []; let v = 0;
      for (const f of flags) {
        if (f & short) v += f & same ? r.u8() : -r.u8();
        else if (!(f & same)) v += r.i16();
        out.push(v);
      }
      return out;
    };
    const xs = coord(2, 16), ys = coord(4, 32);
    const contours = [];
    let s = 0;
    for (const e of ends) {
      contours.push(flags.slice(s, e + 1).map((f, i) => ({ x: xs[s + i], y: ys[s + i], on: !!(f & 1) })));
      s = e + 1;
    }
    glyphs.push({ contours });
  }
  return glyphs;
}

function readCmap(data) {
  const r = new Reader(data);
  r.u16(); const n = r.u16();
  let best = null;
  for (let i = 0; i < n; i++) {
    const pid = r.u16(), eid = r.u16(), off = r.u32();
    if ((pid === 3 && eid === 1) || pid === 0) best ??= off;
  }
  const t = new Reader(data, best);
  if (t.u16() !== 4) throw new Error('cmap format 4 expected');
  t.u16(); t.u16();
  const segs = t.u16() / 2; t.p += 6;
  const ends = Array.from({ length: segs }, () => t.u16()); t.u16();
  const starts = Array.from({ length: segs }, () => t.u16());
  const deltas = Array.from({ length: segs }, () => t.i16());
  const rangeBase = t.p;
  const ranges = Array.from({ length: segs }, () => t.u16());
  return (code) => {
    for (let i = 0; i < segs; i++) {
      if (code > ends[i] || code < starts[i]) continue;
      if (!ranges[i]) return (code + deltas[i]) & 0xffff;
      const gi = data.readUInt16BE(rangeBase + i * 2 + ranges[i] + (code - starts[i]) * 2);
      return gi ? (gi + deltas[i]) & 0xffff : 0;
    }
    return 0;
  };
}

function coverage(data, off) {
  const r = new Reader(data, off);
  const fmt = r.u16(), n = r.u16(), map = new Map();
  if (fmt === 1) for (let i = 0; i < n; i++) map.set(r.u16(), i);
  else for (let i = 0; i < n; i++) {
    const s = r.u16(), e = r.u16(), idx = r.u16();
    for (let g = s; g <= e; g++) map.set(g, idx + g - s);
  }
  return map;
}

function classDef(data, off) {
  const r = new Reader(data, off);
  const fmt = r.u16(), map = new Map();
  if (fmt === 1) {
    const s = r.u16(), n = r.u16();
    for (let i = 0; i < n; i++) map.set(s + i, r.u16());
  } else {
    const n = r.u16();
    for (let i = 0; i < n; i++) { const s = r.u16(), e = r.u16(), c = r.u16(); for (let g = s; g <= e; g++) map.set(g, c); }
  }
  return map;
}

const valueSize = (f) => 2 * [...f.toString(2)].filter((c) => c === '1').length;
// Only XAdvance (bit 0x4) matters for horizontal kerning; read it from a ValueRecord.
function xAdvance(data, p, f) {
  if (!(f & 4)) return 0;
  const before = valueSize(f & 3);
  return data.readInt16BE(p + before);
}

// GPOS lookup type 2 (pair adjustment), reached through the 'kern' feature.
function readKerning(data) {
  if (!data) return () => 0;
  const r = new Reader(data);
  r.u32(); r.u16();
  const featOff = r.u16(), lookOff = r.u16();
  const fr = new Reader(data, featOff);
  const lookups = new Set();
  const nf = fr.u16();
  for (let i = 0; i < nf; i++) {
    const tag = data.toString('latin1', fr.p, fr.p + 4); fr.p += 4;
    const off = fr.u16();
    if (tag !== 'kern') continue;
    const f = new Reader(data, featOff + off); f.u16();
    for (let k = f.u16(); k > 0; k--) lookups.add(f.u16());
  }
  const subtables = [];
  const ll = new Reader(data, lookOff);
  const nl = ll.u16();
  const lookOffs = Array.from({ length: nl }, () => ll.u16());
  for (const li of [...lookups].sort((a, b) => a - b)) {
    const base = lookOff + lookOffs[li];
    const l = new Reader(data, base);
    const type = l.u16(); l.u16();
    for (let n = l.u16(); n > 0; n--) {
      let st = base + l.u16();
      if (type === 9) { const e = new Reader(data, st); e.u16(); const t = e.u16(); st += e.u32(); if (t !== 2) continue; }
      else if (type !== 2) continue;
      subtables.push(st);
    }
  }
  const parsed = subtables.map((st) => {
    const s = new Reader(data, st);
    const fmt = s.u16(), cov = coverage(data, st + s.u16()), f1 = s.u16(), f2 = s.u16();
    const recSize = valueSize(f1) + valueSize(f2);
    if (fmt === 1) {
      const n = s.u16(); const sets = Array.from({ length: n }, () => st + s.u16());
      return (a, b) => {
        const ci = cov.get(a); if (ci === undefined) return null;
        const pr = new Reader(data, sets[ci]);
        for (let k = pr.u16(); k > 0; k--) {
          const second = pr.u16();
          if (second === b) return xAdvance(data, pr.p, f1);
          pr.p += recSize;
        }
        return null;
      };
    }
    const cd1 = classDef(data, st + s.u16()), cd2 = classDef(data, st + s.u16());
    s.u16(); const n2 = s.u16(); // class1Count is implied by classDef1
    const recs = s.p;
    return (a, b) => {
      if (!cov.has(a)) return null;
      const c1 = cd1.get(a) ?? 0, c2 = cd2.get(b) ?? 0;
      return xAdvance(data, recs + (c1 * n2 + c2) * recSize, f1);
    };
  });
  return (a, b) => {
    for (const fn of parsed) { const v = fn(a, b); if (v !== null) return v; }
    return 0;
  };
}

export function loadFont(path) {
  const buf = readFileSync(path);
  const t = buf.readUInt32BE(0) === 0x774f4632 ? readWoff2Tables(buf) : readSfntTables(buf);
  const head = t.head.data, hhea = t.hhea.data, maxp = t.maxp.data;
  const unitsPerEm = head.readUInt16BE(18);
  const numGlyphs = maxp.readUInt16BE(4);
  const numHMetrics = hhea.readUInt16BE(34);
  const glyphs = t.glyf.transformed
    ? decodeTransformedGlyf(t.glyf.data)
    : decodePlainGlyf(t.glyf.data, t.loca.data, numGlyphs, head.readInt16BE(50) === 1);
  const hm = t.hmtx.data;
  // A transformed hmtx starts with a flags byte; advances come first either way.
  const hOff = t.hmtx.transformed ? 1 : 0, stride = t.hmtx.transformed ? 2 : 4;
  const advance = (g) => hm.readUInt16BE(hOff + Math.min(g, numHMetrics - 1) * stride);
  return { unitsPerEm, glyphs, advance, glyphOf: readCmap(t.cmap.data), kern: readKerning(t.GPOS?.data) };
}

function glyphContours(font, g, m = [1, 0, 0, 1, 0, 0]) {
  const glyph = font.glyphs[g];
  const tr = ({ x, y, on }) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5], on });
  if (glyph.comps) {
    return glyph.comps.flatMap(({ glyph: cg, m: cm }) => {
      const mm = [m[0] * cm[0] + m[2] * cm[1], m[1] * cm[0] + m[3] * cm[1], m[0] * cm[2] + m[2] * cm[3], m[1] * cm[2] + m[3] * cm[3], m[0] * cm[4] + m[2] * cm[5] + m[4], m[1] * cm[4] + m[3] * cm[5] + m[5]];
      return glyphContours(font, cg, mm);
    });
  }
  return glyph.contours.map((c) => c.map(tr));
}

const fmt = (v) => {
  const s = (Math.round(v * 100) / 100).toString();
  return s === '-0' ? '0' : s;
};

function contourPath(pts, ox, oy, scale) {
  const P = (p) => `${fmt(ox + p.x * scale)} ${fmt(oy - p.y * scale)}`;
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, on: true });
  let start = pts.findIndex((p) => p.on);
  let ring;
  if (start < 0) { ring = [mid(pts[0], pts[1]), ...pts.slice(1), pts[0]]; start = 0; }
  else ring = [...pts.slice(start), ...pts.slice(0, start)];
  let d = `M${P(ring[0])}`;
  let ctrl = null;
  for (let i = 1; i <= ring.length; i++) {
    const p = ring[i % ring.length];
    if (p.on) { d += ctrl ? `Q${P(ctrl)} ${P(p)}` : `L${P(p)}`; ctrl = null; }
    else if (ctrl) { const m = mid(ctrl, p); d += `Q${P(ctrl)} ${P(m)}`; ctrl = p; }
    else ctrl = p;
  }
  return d + 'Z';
}

// Lays out one line. Returns { d, width, parts }; (x, y) is the left end of the baseline,
// parts[i] is the path of the i-th character so callers can colour a run differently.
export function textPath(font, text, { x = 0, y = 0, size, tracking = 0 }) {
  const scale = size / font.unitsPerEm;
  let pen = 0, prev = null;
  const parts = [];
  for (const ch of text) {
    const g = font.glyphOf(ch.codePointAt(0));
    if (!g && ch !== ' ') throw new Error(`glyph missing for ${JSON.stringify(ch)}`);
    if (prev !== null) pen += font.kern(prev, g) * scale + tracking * size;
    parts.push(glyphContours(font, g).map((c) => contourPath(c, x + pen, y, scale)).join(''));
    pen += font.advance(g) * scale;
    prev = g;
  }
  return { d: parts.join(''), width: pen, parts };
}

