// Renders profile/README.md the way GitHub does and screenshots it with headless Chrome.
//
//   node tools/page/preview.mjs
//
// Writes preview/page-<846|292>-<light|dark>.png, preview/banner-frame-<light|dark>.png (a still
// frame of the banner mid-animation) and exits non-zero when the banner does not move.
// Needs the GitHub CLI (`gh`, signed in) and Chrome; CHROME overrides the Chrome path.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = join(ROOT, 'preview');
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CSS = 'https://cdn.jsdelivr.net/npm/github-markdown-css@5.8.1';
const WIDTHS = [846, 292];
const THEMES = { light: '#ffffff', dark: '#0d1117' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function cached(url) {
  const file = join(OUT, '.cache', url.split('/').pop());
  if (!existsSync(file)) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    mkdirSync(join(OUT, '.cache'), { recursive: true });
    writeFileSync(file, await res.text());
  }
  return readFileSync(file, 'utf8');
}

function renderMarkdown() {
  return execFileSync('gh', ['api', 'markdown', '-f', 'mode=gfm', '-f', 'context=SocialAPI-AI/.github', '-F', `text=@${join(ROOT, 'profile/README.md')}`], { encoding: 'utf8' });
}

function page(html, css, width, background) {
  // The base makes the README's relative image paths resolve from profile/, as on GitHub.
  return `<!doctype html><html><head><meta charset="utf-8"><base href="${pathToFileURL(join(ROOT, 'profile/')).href}">
<style>${css}
body{margin:0;padding:16px;background:${background}}
.markdown-body{box-sizing:content-box;width:${width}px;font-size:16px}
</style></head><body><article class="markdown-body">${html}</article></body></html>`;
}

// A small Chrome DevTools Protocol client over the WebSocket built into Node 22.
async function launchChrome() {
  const profile = mkdtempSync(join(tmpdir(), 'page-preview-'));
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--force-prefers-no-reduced-motion', '--allow-file-access-from-files', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((resolve, reject) => {
    let err = '';
    proc.stderr.on('data', (d) => {
      err += d;
      const m = err.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) resolve(m[1]);
    });
    proc.on('exit', (code) => reject(new Error(`Chrome exited (${code}): ${err}`)));
  });
  const ws = new WebSocket(wsUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const pending = new Map(), listeners = [];
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
    } else listeners.forEach((fn) => fn(msg));
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    pending.set(++id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const s = (method, params) => send(method, params, sessionId);
  await s('Page.enable');
  return {
    send: s,
    async open(url, { width, height = 900, scale = 1, scheme = 'light' }) {
      await s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }, { name: 'prefers-reduced-motion', value: 'no-preference' }] });
      await s('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
      // GitHub's page ground, so a bare SVG frame shows the way it sits on the page.
      await s('Emulation.setDefaultBackgroundColorOverride', { color: scheme === 'dark' ? { r: 13, g: 17, b: 23, a: 1 } : { r: 255, g: 255, b: 255, a: 1 } });
      const loaded = new Promise((r) => listeners.push(function on(m) {
        if (m.method === 'Page.loadEventFired' && m.sessionId === sessionId) { listeners.splice(listeners.indexOf(on), 1); r(); }
      }));
      await s('Page.navigate', { url });
      await loaded;
    },
    async shot(file, { fullPage = false } = {}) {
      let clip;
      if (fullPage) {
        const { result } = await s('Runtime.evaluate', { expression: '[document.documentElement.scrollWidth, document.documentElement.scrollHeight]', returnByValue: true });
        clip = { x: 0, y: 0, width: result.value[0], height: result.value[1], scale: 1 };
      }
      const { data } = await s('Page.captureScreenshot', { format: 'png', captureBeyondViewport: fullPage, ...(clip && { clip }) });
      const buf = Buffer.from(data, 'base64');
      if (file) writeFileSync(file, buf);
      return buf;
    },
    async close() {
      // Chrome drops the socket before it answers Browser.close, so wait for the exit instead.
      const exited = new Promise((r) => (proc.exitCode !== null ? r() : proc.on('exit', r)));
      send('Browser.close').catch(() => {});
      await Promise.race([exited, sleep(5000).then(() => proc.kill())]);
      ws.close();
      // Chrome's helper processes can hold the profile a little after the browser exits.
      // A leftover folder in the temp dir is harmless, so cleanup never fails the preview.
      try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch {}
    },
  };
}

mkdirSync(OUT, { recursive: true });
const html = renderMarkdown();
const css = { light: await cached(`${CSS}/github-markdown-light.css`), dark: await cached(`${CSS}/github-markdown-dark.css`) };
const chrome = await launchChrome();
const written = [];
try {
  for (const width of WIDTHS) {
    for (const [scheme, bg] of Object.entries(THEMES)) {
      const name = `page-${width}-${scheme}`;
      const file = join(OUT, `${name}.html`);
      writeFileSync(file, page(html, css[scheme], width, bg));
      await chrome.open(pathToFileURL(file).href, { width: width + 32, scale: width < 400 ? 2 : 1, scheme });
      await sleep(1500);
      await chrome.shot(join(OUT, `${name}.png`), { fullPage: true });
      written.push(`preview/${name}.png`);
    }
  }
  let moving = true;
  for (const scheme of Object.keys(THEMES)) {
    const svg = pathToFileURL(join(ROOT, `profile/assets/page/banner-${scheme}.svg`)).href;
    await chrome.open(svg, { width: 846, height: 364, scale: 2, scheme });
    await sleep(3000);
    const a = await chrome.shot(join(OUT, `banner-frame-${scheme}.png`));
    await sleep(2000);
    const b = await chrome.shot();
    written.push(`preview/banner-frame-${scheme}.png`);
    if (a.equals(b)) { moving = false; console.error(`banner-${scheme}.svg: two frames 2 s apart are identical`); }
  }
  console.log(written.join('\n'));
  if (!moving) process.exitCode = 1;
} finally {
  await chrome.close();
}
