// Generates the organization page artwork in profile/assets/page/: the animated banner and the
// SDK and tool cards, each in a light and a dark file. Text is outlined to paths, so no file
// needs a font. Same inputs, same bytes.
//
//   BRAND_DIR=<website checkout> node tools/page/build.mjs
//
// Inputs: the website's checkout (BRAND_DIR, the folder that holds app/fonts/ and public/) for
// Satoshi and the platform marks; Sora and JetBrains Mono (both OFL, see tools/page/FONTS.md)
// are fetched once from a pinned Fontsource release into tools/page/.cache/.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadFont, textPath } from './font.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = join(ROOT, 'profile/assets/page');
const CACHE = join(ROOT, 'tools/page/.cache');
const { BRAND_DIR } = process.env;
const BRAND_FILES = ['app/fonts/Satoshi-Medium.woff2', 'app/fonts/Satoshi-Regular.woff2', 'public/platforms'];
if (!BRAND_DIR || !BRAND_FILES.every((f) => existsSync(join(BRAND_DIR, f)))) {
  console.error(`Set BRAND_DIR to the folder of the website's checkout that holds app/fonts/ and public/ (now: ${BRAND_DIR || 'not set'}).`);
  process.exit(1);
}

const FONTSOURCE = 'https://cdn.jsdelivr.net/npm/@fontsource';
const REMOTE_FONTS = {
  sora700: `${FONTSOURCE}/sora@5.2.8/files/sora-latin-700-normal.woff2`,
  mono400: `${FONTSOURCE}/jetbrains-mono@5.2.8/files/jetbrains-mono-latin-400-normal.woff2`,
};

async function cachedFont(url) {
  const file = join(CACHE, url.split('/').pop());
  if (!existsSync(file)) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  return loadFont(file);
}

const F = {
  satoshi: loadFont(join(BRAND_DIR, 'app/fonts/Satoshi-Medium.woff2')),
  satoshiRegular: loadFont(join(BRAND_DIR, 'app/fonts/Satoshi-Regular.woff2')),
  sora: await cachedFont(REMOTE_FONTS.sora700),
  mono: await cachedFont(REMOTE_FONTS.mono400),
};

// Visual tokens from the brand's design rules.
const THEMES = {
  light: { ink: '#171717', muted: '#737373', line: '#e5e5e5', strong: '#d4d4d4', green: '#22c55e', logo: { hex: '#0a0a0a', hexOpacity: 0.18, spoke: '#404040', node: '#2a2a2a', word: '#0a0a0a', glow: 0.12 } },
  dark: { ink: '#f0f6fc', muted: '#9198a1', line: '#3d444d', strong: '#656c76', green: '#4ade80', logo: { hex: '#ffffff', hexOpacity: 0.15, spoke: '#d4d4d4', node: '#e5e5e5', word: '#fafafa', glow: 0.15 } },
};

const num = (v) => {
  const s = (Math.round(v * 100) / 100).toString();
  return s === '-0' ? '0' : s;
};

const text = (font, str, { x, y, size, tracking = 0, fill, anchor = 'start' }) => {
  let { d, width } = textPath(font, str, { x: 0, y, size, tracking });
  const left = anchor === 'end' ? x - width : anchor === 'middle' ? x - width / 2 : x;
  ({ d } = textPath(font, str, { x: left, y, size, tracking }));
  return `<path fill="${fill}" d="${d}"/>`;
};

// The website's logo (public/logo.svg and logo-dark.svg), with its Sora wordmark outlined.
function logo(t, x, y) {
  const L = t.logo;
  const spokes = [[22, 7], [35, 14.5], [35, 29.5], [22, 37], [9, 29.5], [9, 14.5]];
  const mark = [
    `<circle cx="22" cy="22" r="9" fill="#22c55e" fill-opacity="${L.glow}"/>`,
    `<polygon points="22,7 35,14.5 35,29.5 22,37 9,29.5 9,14.5" stroke="${L.hex}" stroke-width="1" stroke-opacity="${L.hexOpacity}" fill="none" stroke-linejoin="round"/>`,
    ...spokes.map(([a, b]) => `<line x1="${a}" y1="${b}" x2="22" y2="22" stroke="${L.spoke}" stroke-width="1.75" stroke-opacity="0.75"/>`),
    ...spokes.map(([a, b]) => `<circle cx="${a}" cy="${b}" r="3" fill="${L.node}"/>`),
    `<circle cx="22" cy="22" r="5.5" fill="#22c55e"/>`,
  ].join('');
  // textLength="106" lengthAdjust="spacingAndGlyphs" in the source: a horizontal squeeze.
  const word = textPath(F.sora, 'SocialAPI.ai', { x: 0, y: 29, size: 20, tracking: -0.02 });
  const sx = 106 / word.width;
  const wordmark = `<g transform="translate(56 0) scale(${num(sx)} 1)"><path fill="${L.word}" d="${word.parts.slice(0, 9).join('')}"/><path fill="#22c55e" d="${word.parts.slice(9).join('')}"/></g>`;
  return { mark, full: `<g transform="translate(${x} ${y})">${mark}${wordmark}</g>` };
}

// Platform marks, in the order of the coverage chart.
const PLATFORMS = [
  ['instagram', 'instagram_logo.svg', 'instagram.svg'],
  ['facebook', 'facebook_logo.svg', 'facebook.svg'],
  ['threads', 'threads_logo.svg', 'threads.svg'],
  ['tiktok', 'tiktok_logo.svg', 'tiktok.svg'],
  ['youtube', 'youtube_logo.svg', 'youtube.svg'],
  ['x', 'x_logo.svg', 'x.svg'],
  ['bluesky', 'bluesky_logo.svg', 'bluesky.svg'],
  ['pinterest', 'pinterest_logo.svg', 'pinterest.svg'],
  ['linkedin', 'linkedin_logo.svg', 'linkedin.svg'],
  ['telegram', 'telegram_logo.svg', 'telegram.svg'],
  ['whatsapp', 'whatsapp_logo.svg', 'whatsapp.svg'],
  ['google-business', 'gmb_logo.svg', 'google-business.svg'],
  ['zalo', 'zalo_logo.svg', 'zalo.svg'],
];
// Marks drawn in black lose themselves on GitHub's dark page: the dark banner uses the mono mark.
const BLACK_MARKS = new Set(['threads', 'tiktok', 'x']);

function inlineMark(file, id, x, y, size, fill) {
  const src = readFileSync(file, 'utf8')
    .replace(/<\?xml[^>]*>|<!DOCTYPE[^>]*>|<!--[\s\S]*?-->/g, '')
    // The flat files carry desaturated brand colours; the brand's design rules name the right ones.
    .replace(/#4460A0/gi, '#1877F2')
    .replace(/#c4302b/gi, '#FF0000');
  const [, attrs, body] = src.match(/<svg\b([^>]*)>([\s\S]*)<\/svg>/);
  const viewBox = attrs.match(/viewBox="([^"]+)"/)[1];
  const rootFill = fill ?? attrs.match(/\sfill="([^"]+)"/)?.[1];
  const inner = body
    .replace(/<title>[\s\S]*?<\/title>|<desc>[\s\S]*?<\/desc>/g, '')
    .replace(/\bid="([^"]+)"/g, (_, v) => `id="${id}-${v}"`)
    .replace(/url\(#([^)]+)\)/g, (_, v) => `url(#${id}-${v})`)
    .replace(/href="#([^"]+)"/g, (_, v) => `href="#${id}-${v}"`)
    .replace(/fill="currentColor"/g, `fill="${fill}"`)
    .replace(/\s+/g, ' ')
    .replace(/>\s+</g, '><')
    .trim();
  return `<svg x="${num(x)}" y="${num(y)}" width="${size}" height="${size}" viewBox="${viewBox}"${rootFill ? ` fill="${rootFill}"` : ''}>${inner}</svg>`;
}

// The banner: logo, headline, and the 13 marks wired by 1px rules into one hub.
function banner(themeName) {
  const t = THEMES[themeName];
  const W = 846, H = 364;
  const R = 12; // corner radius of the frame and of every bend in the wiring
  const tile = 40, tileTop = 300, busY = 262.5;
  const step = (W - 48 - tile) / 12;
  const xs = PLATFORMS.map((_, i) => Math.round(24 + tile / 2 + i * step) + 0.5);
  const hubX = Math.round((xs[11] + xs[12]) / 2) + 0.5;
  const hub = { size: 88, cy: 150 };
  const hubBottom = hub.cy + hub.size / 2;

  const wires = xs.map((x) => {
    const dir = x < hubX ? 1 : -1;
    const run = Math.abs(hubX - x) - 2 * R;
    const d = `M${x} ${tileTop}V${busY + R}A${R} ${R} 0 0 ${dir > 0 ? 1 : 0} ${x + dir * R} ${busY}H${hubX - dir * R}A${R} ${R} 0 0 ${dir > 0 ? 0 : 1} ${hubX} ${busY - R}V${hubBottom}`;
    const length = (tileTop - busY - R) + Math.PI * R / 2 + run + Math.PI * R / 2 + (busY - R - hubBottom);
    return { d, length };
  });

  const T = 8; // seconds per cycle
  const SPEED = 230; // px per second along a wire
  const DASH = 22;
  const ORDER = [0, 7, 3, 10, 5, 12, 1, 8, 4, 11, 2, 9, 6]; // arrival order, spread across the row
  const keyframes = [], pulses = [];
  wires.forEach(({ d, length }, i) => {
    const L = num(length);
    const travel = Math.min(length / SPEED, T * 0.6);
    const pct = num((travel / T) * 100);
    const delay = num((ORDER.indexOf(i) * T) / PLATFORMS.length);
    keyframes.push(`@keyframes p${i}{0%{stroke-dashoffset:${DASH}}${pct}%,100%{stroke-dashoffset:-${L}}}`);
    // The inline offset is the still frame (reduced motion): a pulse leaving every mark.
    pulses.push(`<path class="pulse" d="${d}" stroke-dasharray="${DASH} ${num(length + 2 * DASH)}" style="stroke-dashoffset:-2;animation:p${i} ${T}s cubic-bezier(.45,0,.3,1) -${delay}s infinite"/>`);
  });

  const marks = PLATFORMS.map(([id, colour, mono], i) => {
    const x0 = xs[i] - 0.5 - tile / 2;
    const darkMono = themeName === 'dark' && BLACK_MARKS.has(id);
    const file = darkMono ? join(BRAND_DIR, 'public/platforms/mono', mono) : join(BRAND_DIR, 'public/platforms', colour);
    return `<rect x="${num(x0 + 0.5)}" y="${tileTop + 0.5}" width="${tile - 1}" height="${tile - 1}" rx="8" fill="none" stroke="${t.line}"/>` +
      inlineMark(file, id, x0 + 9, tileTop + 9, 22, darkMono ? t.ink : undefined);
  }).join('');

  const L = logo(t, 24, 10);
  const hubLeft = hubX - 0.5 - hub.size / 2;
  const hubMark = `<rect x="${num(hubLeft + 0.5)}" y="${hub.cy - hub.size / 2 + 0.5}" width="${hub.size - 1}" height="${hub.size - 1}" rx="${R}" fill="none" stroke="${t.line}"/>` +
    `<g transform="translate(${num(hubX - 0.5 - 35.2)} ${hub.cy - 35.2}) scale(1.6)">${L.mark}</g>` +
    `<circle class="ring" cx="${num(hubX - 0.5)}" cy="${hub.cy}" r="9" fill="none" stroke="${t.green}" stroke-width="1"/>`;

  const headline = [
    text(F.satoshi, 'The unified social media API', { x: 32, y: 140, size: 52, tracking: -0.015, fill: t.ink }),
    text(F.satoshi, 'to publish and reply.', { x: 32, y: 200, size: 52, tracking: -0.015, fill: t.ink }),
  ].join('');

  const host = text(F.mono, 'api.social-api.ai', { x: W - 24, y: 37, size: 13, fill: t.muted, anchor: 'end' });
  const hostWidth = textPath(F.mono, 'api.social-api.ai', { size: 13 }).width;

  const style = [
    `.wire{fill:none;stroke:${t.line};stroke-width:1}`,
    `.pulse{fill:none;stroke:${t.green};stroke-width:2;stroke-linecap:round}`,
    `.ring{transform-box:fill-box;transform-origin:center;opacity:0;animation:ring ${T}s ease-out infinite}`,
    `@keyframes ring{0%{transform:scale(1);opacity:.7}40%,100%{transform:scale(4.2);opacity:0}}`,
    ...keyframes,
    `@media (prefers-reduced-motion:reduce){.pulse,.ring{animation:none!important}}`,
  ].join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="title">` +
    `<title id="title">SocialAPI.ai: the unified social media API to publish and reply, across 13 platforms</title>` +
    `<style>${style}</style>` +
    `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="${R}" fill="none" stroke="${t.line}"/>` +
    `<path d="M0 64.5H${W}" stroke="${t.line}"/>` +
    L.full +
    `<circle cx="${num(W - 24 - hostWidth - 12)}" cy="32.5" r="3" fill="${t.green}"/>` + host +
    headline +
    wires.map((w) => `<path class="wire" d="${w.d}"/>`).join('') +
    pulses.join('') +
    hubMark + marks +
    `</svg>\n`;
}

// SDK and tool cards. Each links its public repo from the README.
const CARDS = [
  { slug: 'python', name: 'Python', kind: 'SDK', blurb: 'Python client for the REST API', repo: 'SocialAPI-AI/socialapi-python' },
  { slug: 'go', name: 'Go', kind: 'SDK', blurb: 'Go client for the REST API', repo: 'SocialAPI-AI/socialapi-go' },
  { slug: 'typescript', name: 'TypeScript', kind: 'SDK', blurb: 'TypeScript client for the REST API', repo: 'SocialAPI-AI/socialapi-typescript', soon: true },
  { slug: 'dotnet', name: '.NET', kind: 'SDK', blurb: '.NET client for the REST API', repo: 'SocialAPI-AI/socialapi-dotnet', soon: true },
  { slug: 'java', name: 'Java', kind: 'SDK', blurb: 'Java client for the REST API', repo: 'SocialAPI-AI/socialapi-java', soon: true },
  { slug: 'rust', name: 'Rust', kind: 'SDK', blurb: 'Rust client for the REST API', repo: 'SocialAPI-AI/socialapi-rust', soon: true },
  { slug: 'cli', name: 'CLI', kind: 'Tool', blurb: 'Publish and reply from a terminal', repo: 'SocialAPI-AI/socialapi-cli' },
  { slug: 'agent', name: 'Agent skills', kind: 'Agents', blurb: 'Skills and a plugin for AI agents', repo: 'SocialAPI-AI/socialapi-agent' },
  { slug: 'n8n', name: 'n8n node', kind: 'n8n', blurb: 'Action and trigger nodes for n8n', repo: 'SocialAPI-AI/n8n-nodes-socialapi' },
];
const CARD_W = 276, CARD_H = 120;

function card(c, themeName) {
  const t = THEMES[themeName];
  const W = CARD_W, H = CARD_H;
  const parts = [
    `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="12" fill="none" stroke="${t.line}"/>`,
    text(F.satoshi, c.name, { x: 20, y: 40, size: 20, tracking: -0.01, fill: t.ink }),
    text(F.satoshiRegular, c.blurb, { x: 20, y: 64, size: 14, fill: t.muted }),
    `<path d="M1 82.5H${W - 1}" stroke="${t.line}"/>`,
  ];
  if (c.soon) {
    const label = 'Coming soon';
    const w = textPath(F.mono, label, { size: 11 }).width + 16;
    parts.push(`<rect x="${num(W - 16 - w + 0.5)}" y="20.5" width="${num(w)}" height="21" rx="4" fill="none" stroke="${t.strong}" stroke-dasharray="3 2"/>`);
    parts.push(text(F.mono, label, { x: W - 24, y: 35, size: 11, fill: t.muted, anchor: 'end' }));
    // The drawn off state: a hollow ring where a published package shows the green dot.
    parts.push(`<circle cx="24" cy="101" r="3" fill="none" stroke="${t.strong}" stroke-width="1"/>`);
  } else {
    parts.push(text(F.mono, c.kind.toUpperCase(), { x: W - 20, y: 35, size: 10, tracking: 0.12, fill: t.muted, anchor: 'end' }));
    parts.push(`<circle cx="24" cy="101" r="3" fill="${t.green}"/>`);
  }
  parts.push(text(F.mono, c.repo.split('/')[1], { x: 36, y: 105, size: 12, fill: t.ink }));
  parts.push(`<path d="M${W - 30} ${107}L${W - 21} ${98}M${W - 28} ${97.5}H${W - 20.5}V${105}" fill="none" stroke="${t.muted}" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="title">` +
    `<title id="title">${c.name}: ${c.blurb}${c.soon ? ' (coming soon)' : ''}. ${c.repo}</title>${parts.join('')}</svg>\n`;
}

mkdirSync(OUT, { recursive: true });
const write = (name, body) => {
  writeFileSync(join(OUT, name), body);
  console.log(`${join('profile/assets/page', name)}  ${(body.length / 1024).toFixed(1)} KB`);
};
for (const theme of Object.keys(THEMES)) {
  write(`banner-${theme}.svg`, banner(theme));
  for (const c of CARDS) write(`card-${c.slug}-${theme}.svg`, card(c, theme));
}
