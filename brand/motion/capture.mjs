#!/usr/bin/env node
/**
 * Records the real extension on open films for the YouTube film's montage.
 *
 *   node brand/motion/capture.mjs            → .output/motion/rec/{en,ru}/{tos,sintel,ed}/
 *
 * Opens Chrome for Testing with the E2E build (its window hooks let the script switch the interface
 * and explanation language) and a persistent profile in .output/motion/rec-profile. On the first run
 * the welcome page opens: connect your AI there yourself (the script never touches keys), then create
 * the file .output/motion/rec/ready to start. For each film the script drops the subtitle file on the
 * video like a user, steps the video frame by frame through the line and screenshots it at
 * 1920×1080, clicks the word, and screenshots the card while the AI thinks and when it has answered.
 *
 * Clips and subtitles come from Wikimedia Commons (see brand/motion/README.md), in .output/motion/clips.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { Builder, Key } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const OUT = join(root, '.output', 'motion');
const CLIPS = join(OUT, 'clips');
const REC = join(OUT, 'rec');
const READY = join(REC, 'ready');
const EXT = join(root, '.output', 'chrome-mv3-e2e');
const HOST = 'subtext-overlay';
const PORT = 5577;

/** The line to stop on and the word to click, per film (times in the trimmed clip). */
const FILMS = [
  { id: 'tos', srt: 'Tears of Steel.srt', cue: 1, word: 'freaked' },
  { id: 'sintel', srt: 'Sintel.srt', cue: 1, word: 'kindred' },
  { id: 'ed', srt: 'Elephants Dream.srt', match: 'clockwork', word: 'clockwork' },
];
/** Bottom-centre subtitles and the dark card, as in the rest of the film. */
const LOOK = { panel: { layout: 'bottom', compact: 'on' }, theme: 'dark' };
const PASSES = [
  { lang: 'en', settings: { uiLang: 'en', outLang: 'en-simple', ...LOOK } },
  { lang: 'ru', settings: { uiLang: 'ru', outLang: 'ru', ...LOOK } },
];
const PLAY_FRAMES = 18; // 0.75 s of 24 fps video before the click

const TYPES = {
  '.mp4': 'video/mp4',
  '.srt': 'text/plain; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
};
const page = (clip) => `<!doctype html><meta charset="utf-8"><title>${clip}</title>
<body style="margin:0;background:#000;overflow:hidden">
<video src="/${clip}/${clip}.mp4" muted playsinline preload="auto"
  style="position:fixed;inset:0;width:100vw;height:100vh;object-fit:contain;background:#000"></video>`;

const server = createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  if (url.pathname === '/page.html') {
    res.writeHead(200, { 'content-type': TYPES['.html'] });
    return res.end(page(url.searchParams.get('clip')));
  }
  const file = join(CLIPS, decodeURIComponent(url.pathname));
  if (!file.startsWith(CLIPS) || !existsSync(file)) {
    res.writeHead(404);
    return res.end();
  }
  const buf = readFileSync(file);
  const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? '');
  if (range) {
    const a = Number(range[1]);
    const b = range[2] ? Number(range[2]) : buf.length - 1;
    res.writeHead(206, {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      'content-range': `bytes ${a}-${b}/${buf.length}`,
      'accept-ranges': 'bytes',
      'content-length': b - a + 1,
    });
    return res.end(buf.subarray(a, b + 1));
  }
  res.writeHead(200, {
    'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
    'accept-ranges': 'bytes',
  });
  res.end(buf);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

process.env.SE_FORCE_BROWSER_DOWNLOAD ??= 'true';
const options = new chrome.Options()
  .setBrowserVersion('stable')
  .addArguments(
    `--load-extension=${EXT}`,
    `--disable-extensions-except=${EXT}`,
    `--user-data-dir=${join(OUT, 'rec-profile')}`,
    '--window-size=1280,860',
    '--force-color-profile=srgb',
    '--hide-scrollbars',
  );
const driver = await new Builder().forBrowser('chrome').setChromeOptions(options).build();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function cues(srt) {
  const ts = (s) =>
    s.split(/[:,.]/).reduce((a, p, i) => (i < 3 ? a * 60 + Number(p) : a + Number(p) / 1000), 0);
  return readFileSync(srt, 'utf8')
    .replace(/\r/g, '')
    .split(/\n\s*\n/)
    .map((b) => /(\S+)\s*-->\s*(\S+)\n([\s\S]*)/.exec(b))
    .filter(Boolean)
    .map((m) => ({ a: ts(m[1]), b: ts(m[2]), text: m[3].trim() }));
}

async function hook(op, payload) {
  const res = await driver.executeAsyncScript(
    `const [op, payload, done] = arguments; const id = Math.random();
     const on = (e) => { if (e.data && e.data.type === 'subtext-e2e-result' && e.data.id === id) { removeEventListener('message', on); done(e.data); } };
     addEventListener('message', on); postMessage({ type: 'subtext-e2e', id, op, payload }, '*');`,
    op,
    payload,
  );
  if (res.error) throw new Error(`hook ${op}: ${res.error}`);
  return res.result;
}

const shadow = (js) =>
  driver.executeScript(`const root = document.querySelector('${HOST}').shadowRoot; ${js}`);

async function shot(file) {
  const { data } = await driver.sendAndGetDevToolsCommand('Page.captureScreenshot', {
    format: 'jpeg',
    quality: 93,
  });
  writeFileSync(file, Buffer.from(data, 'base64'));
}

async function seek(t) {
  await driver.executeAsyncScript(
    `const [t, done] = arguments; const v = document.querySelector('video'); v.pause();
     const fin = () => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 90)));
     if (Math.abs(v.currentTime - t) < 1e-4) return fin();
     v.addEventListener('seeked', fin, { once: true }); v.currentTime = t;`,
    t,
  );
}

async function record(pass, film) {
  const dir = join(REC, pass.lang, film.id);
  mkdirSync(dir, { recursive: true });
  await driver.get(`http://127.0.0.1:${PORT}/page.html?clip=${film.id}`);
  await driver.wait(async () => driver.executeScript(`return !!document.querySelector('${HOST}')`), 10000);
  await hook('settings', pass.settings);
  await driver.executeAsyncScript(
    `const done = arguments[0]; const v = document.querySelector('video');
     if (v.readyState >= 2) done(); else v.addEventListener('loadeddata', () => done(), { once: true });`,
  );
  // Drop the subtitle file on the video, like a user.
  const dropped = await driver.executeAsyncScript(
    `const [path, name, done] = arguments;
     fetch(path).then((r) => r.arrayBuffer()).then((buf) => {
       const v = document.querySelector('video'); const r = v.getBoundingClientRect();
       const dt = new DataTransfer(); dt.items.add(new File([buf], name, { type: 'text/plain' }));
       const o = { dataTransfer: dt, clientX: r.left + r.width / 3, clientY: r.top + r.height / 2, bubbles: true, cancelable: true };
       v.dispatchEvent(new DragEvent('dragenter', o)); v.dispatchEvent(new DragEvent('dragover', o));
       done(!v.dispatchEvent(new DragEvent('drop', o)));
     }).catch((e) => done(String(e)));`,
    `/${film.id}/${encodeURIComponent(film.srt)}`,
    film.srt,
  );
  if (dropped !== true) throw new Error(`${film.id}: drop not handled (${dropped})`);
  await driver.executeAsyncScript(
    'const d = arguments[0]; document.fonts.ready.then(() => setTimeout(d, 300))',
  );
  // Let the "Subtitles on" toast go before recording.
  await driver
    .wait(async () => !(await shadow(`return !!root.querySelector('.toast')`)), 12000)
    .catch(() => {});

  const list = cues(join(CLIPS, film.id, film.srt));
  const cue = film.match ? list.find((c) => c.text.toLowerCase().includes(film.match)) : list[film.cue];
  const t0 = cue.a + 0.08;
  const frames = [];
  for (let i = 0; i < PLAY_FRAMES; i++) {
    const t = Math.min(cue.b - 0.05, t0 + i / 24);
    await seek(t);
    const f = `play_${String(i).padStart(2, '0')}.jpg`;
    await shot(join(dir, f));
    frames.push({ f, t });
  }
  // Click the word with the real pointer.
  const word = await shadow(
    `const w = [...root.querySelectorAll('.subs .w')].find((e) => e.textContent.toLowerCase().includes(arguments[0]));
     if (!w) return null; const r = w.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height };`.replace(
      'arguments[0]',
      JSON.stringify(film.word),
    ),
  );
  if (!word) throw new Error(`${film.id}: word "${film.word}" not on screen`);
  await driver
    .actions({ async: true })
    .move({ x: Math.round(word.x + word.w / 2), y: Math.round(word.y + word.h / 2) })
    .click()
    .perform();
  await sleep(160);
  await shot(join(dir, 'think.jpg'));
  await driver.wait(
    async () =>
      shadow(
        `const c = root.querySelector('.card'); return !!(c && c.querySelector('.actions') && !c.querySelector('.caret'))`,
      ),
    45000,
    `${film.id}: the card did not finish`,
  );
  await sleep(600);
  await shot(join(dir, 'card.jpg'));
  const card = await shadow(`const c = root.querySelector('.card'); const r = c.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, text: c.innerText }`);
  writeFileSync(join(dir, 'meta.json'), JSON.stringify({ film: film.id, cue, frames, word, card }, null, 2));
  await driver.actions().sendKeys(Key.ESCAPE).perform();
  console.log(
    `${pass.lang}/${film.id}: ${frames.length} frames, card: ${card.text.replace(/\s+/g, ' ').slice(0, 120)}`,
  );
}

try {
  mkdirSync(REC, { recursive: true });
  console.log('Chrome is open. Connect your AI on the welcome page, then create .output/motion/rec/ready');
  while (!existsSync(READY)) await sleep(1000);
  await driver.sendDevToolsCommand('Emulation.setDeviceMetricsOverride', {
    width: 960,
    height: 540,
    deviceScaleFactor: 2,
    mobile: false,
  });
  const only = process.argv[2];
  for (const pass of PASSES) {
    if (only && only !== pass.lang) continue;
    for (const film of FILMS) await record(pass, film);
  }
} finally {
  await driver.quit();
  server.close();
}
