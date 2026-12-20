#!/usr/bin/env node
/**
 * Renders a motion scene frame by frame in headless Chrome and encodes it.
 *
 *   node brand/motion/render.mjs hero en          → .output/motion/hero-en.mp4 (1920×1080, 50 fps)
 *                                                    docs/media/hero-en.gif   (960×540, 25 fps)
 *   node brand/motion/render.mjs hero en --stills 0,2.5,4.2   → PNG stills only (for checking)
 *   options: --fps 50  --gif-fps 25  --gif-width 960  --no-gif  --no-mp4
 *
 * Every frame is drawn by the page's render(t) (see stage.html), so timing is exact and repeatable.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { Builder } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const argv = process.argv.slice(2);
const pos = argv.filter(
  (a, i) => !a.startsWith('--') && !(argv[i - 1] ?? '').match(/^--(fps|gif-fps|gif-width|stills|out-dir)$/),
);
const opt = (name, def) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : def;
};
const flag = (name) => argv.includes(`--${name}`);

const scene = pos[0] ?? 'hero';
const lang = pos[1] ?? 'en';
const fps = Number(opt('fps', 50));
const gifFps = Number(opt('gif-fps', 25));
const gifWidth = Number(opt('gif-width', 960));
const stills = opt('stills', null);
const masterDir = join(root, '.output', 'motion');
const gifDir = opt('out-dir', join(root, 'docs', 'media'));
mkdirSync(masterDir, { recursive: true });
mkdirSync(gifDir, { recursive: true });

const options = new chrome.Options().addArguments(
  '--headless=new',
  '--hide-scrollbars',
  '--allow-file-access-from-files',
  '--force-color-profile=srgb',
  '--window-size=1200,800',
);
const driver = await new Builder().forBrowser('chrome').setChromeOptions(options).build();

function ffmpeg(args) {
  const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], {
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  const done = new Promise((res, rej) =>
    p.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}`)))),
  );
  return { stdin: p.stdin, done };
}
const write = (stream, buf) => new Promise((res) => (stream.write(buf) ? res() : stream.once('drain', res)));

try {
  await driver.sendDevToolsCommand('Emulation.setDeviceMetricsOverride', {
    width: 960,
    height: 540,
    deviceScaleFactor: 2,
    mobile: false,
  });
  const url = pathToFileURL(join(here, 'stage.html')).href + `?scene=${scene}&lang=${lang}`;
  await driver.get(url);
  const { duration } = await driver.executeAsyncScript(
    'const cb = arguments[arguments.length - 1]; window.stageReady.then(cb, (e) => cb({ error: String(e) }));',
  );
  if (!duration) throw new Error(`scene "${scene}" did not load`);

  const shot = async (t) => {
    await driver.executeAsyncScript(
      `const done = arguments[arguments.length - 1]; Promise.resolve(window.render(${t})).then(() => done(document.body.offsetHeight), (e) => done(String(e)));`,
    );
    return Buffer.from(await driver.takeScreenshot(), 'base64');
  };

  if (stills) {
    const dir = join(masterDir, 'stills');
    mkdirSync(dir, { recursive: true });
    for (const t of stills.split(',').map(Number)) {
      const file = join(dir, `${scene}-${lang}-${t.toFixed(2)}.png`);
      writeFileSync(file, await shot(t));
      console.log(file);
    }
  } else {
    const frames = Math.round(duration * fps);
    const mp4 = join(masterDir, `${scene}-${lang}.mp4`);
    const mkv = join(masterDir, `${scene}-${lang}-gifsrc.mkv`);
    const sinks = [];
    if (!flag('no-mp4')) {
      sinks.push(
        ffmpeg([
          '-f',
          'image2pipe',
          '-framerate',
          String(fps),
          '-i',
          '-',
          '-vf',
          'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
          '-c:v',
          'libx264',
          '-preset',
          'slow',
          '-crf',
          '14',
          '-tune',
          'animation',
          '-colorspace',
          'bt709',
          '-color_primaries',
          'bt709',
          '-color_trc',
          'bt709',
          '-color_range',
          'tv',
          '-movflags',
          '+faststart',
          mp4,
        ]),
      );
    }
    if (!flag('no-gif')) {
      // Lossless RGB intermediate at GIF size and rate; the palette pass reads it twice.
      sinks.push(
        ffmpeg([
          '-f',
          'image2pipe',
          '-framerate',
          String(fps),
          '-i',
          '-',
          '-vf',
          `fps=${gifFps},scale=${gifWidth}:-1:flags=lanczos`,
          '-c:v',
          'ffv1',
          '-pix_fmt',
          'bgr0',
          mkv,
        ]),
      );
    }
    const t0 = Date.now();
    for (let i = 0; i < frames; i++) {
      const png = await shot(i / fps);
      for (const s of sinks) await write(s.stdin, png);
      if (i % 50 === 0)
        process.stdout.write(
          `\r${scene}-${lang}: frame ${i}/${frames} (${((Date.now() - t0) / 1000).toFixed(0)} s)`,
        );
    }
    for (const s of sinks) s.stdin.end();
    await Promise.all(sinks.map((s) => s.done));
    console.log(
      `\r${scene}-${lang}: ${frames} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s          `,
    );
    if (!flag('no-mp4')) console.log(`master ${mp4}`);
    if (!flag('no-gif')) {
      const gif = join(gifDir, `${scene}-${lang}.gif`);
      await ffmpeg([
        '-i',
        mkv,
        '-vf',
        'split[a][b];[a]palettegen=max_colors=256:stats_mode=full:reserve_transparent=0[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle',
        '-loop',
        '0',
        gif,
      ]).done;
      console.log(`gif ${gif} (${(statSync(gif).size / 1024 / 1024).toFixed(2)} MB)`);
    }
  }
} finally {
  await driver.quit();
}
