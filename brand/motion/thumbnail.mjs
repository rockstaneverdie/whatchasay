#!/usr/bin/env node
/**
 * Renders the YouTube thumbnail (thumbnail.html) to .output/motion/youtube-thumb-<lang>.png, 1280×720.
 *   node brand/motion/thumbnail.mjs [en] [ru]
 * Needs the real recording in .output/motion/rec (capture.mjs).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { Builder } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', '..', '.output', 'motion');
mkdirSync(out, { recursive: true });
const langs = process.argv.slice(2).length ? process.argv.slice(2) : ['en', 'ru'];

const options = new chrome.Options().addArguments(
  '--headless=new',
  '--hide-scrollbars',
  '--allow-file-access-from-files',
  '--force-color-profile=srgb',
);
const driver = await new Builder().forBrowser('chrome').setChromeOptions(options).build();
try {
  await driver.sendDevToolsCommand('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 720,
    deviceScaleFactor: 1,
    mobile: false,
  });
  for (const lang of langs) {
    await driver.get(pathToFileURL(join(here, 'thumbnail.html')).href + `?lang=${lang}`);
    await driver.executeAsyncScript(
      'const cb = arguments[arguments.length - 1]; window.ready.then(() => cb());',
    );
    const file = join(out, `youtube-thumb-${lang}.png`);
    writeFileSync(file, Buffer.from(await driver.takeScreenshot(), 'base64'));
    console.log(file);
  }
} finally {
  await driver.quit();
}
