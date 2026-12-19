// A test bench for the new-user experience: `pnpm try`.
//
//   1. builds the production Chrome extension (skip with --no-build),
//   2. serves test pages on http://localhost:5555 (fixtures + try.html) and a mock AI on :5556,
//   3. opens Chrome for Testing with a brand-new profile and the extension installed, exactly as a
//      first-time user gets it: the welcome page opens by itself.
//
// Every run starts from a clean profile (pass --keep to reuse .try-profile and keep your settings).
// This is a normal browser, not a WebDriver session, so sites behave as they do for real users.
// Branded Chrome ignores --load-extension since 137; Chrome for Testing is downloaded once by
// Selenium Manager (a dev dependency already). Close the browser window to stop the bench.
import { execSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startMockAi } from './mock-ai.mjs';
import { serve } from './serve-fixtures.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const ext = join(root, '.output', 'chrome-mv3');

if (!args.has('--no-build') || !existsSync(ext)) {
  console.log('Building the Chrome extension…');
  execSync('pnpm build:chrome', { cwd: root, stdio: 'inherit' });
}
if (!existsSync(join(root, 'test/fixtures/media/tone.wav'))) {
  execSync('node scripts/gen-fixture-media.mjs', { cwd: root, stdio: 'inherit' });
}

const require = createRequire(import.meta.url);
const { binaryPaths } = require('selenium-webdriver/common/seleniumManager.js');
console.log('Locating Chrome for Testing (downloads it on first use)…');
const { browserPath } = binaryPaths([
  '--browser',
  'chrome',
  '--browser-version',
  'stable',
  '--force-browser-download',
  '--output',
  'json',
]);
if (!browserPath) throw new Error('Chrome for Testing was not found');

const profile = args.has('--keep')
  ? join(root, '.try-profile')
  : mkdtempSync(join(tmpdir(), 'whatchasay-try-'));
mkdirSync(profile, { recursive: true });

const site = await serve(5555);
const ai = await startMockAi(5556);

const chrome = spawn(
  browserPath,
  [
    `--user-data-dir=${profile}`,
    `--load-extension=${ext}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--autoplay-policy=no-user-gesture-required',
    'http://localhost:5555/try.html',
  ],
  { stdio: 'ignore' },
);

console.log(`
WhatchaSay? test bench
  Test pages:  http://localhost:5555/try.html
  Mock AI:     http://localhost:5556/v1  (models "ok" and "scene"; for testing without a key)
  Profile:     ${profile}${args.has('--keep') ? ' (kept)' : ' (fresh, deleted when you close the browser)'}
Close the browser window to stop.
`);

chrome.on('exit', () => {
  site.close();
  ai.server.close();
  if (!args.has('--keep')) rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
  process.exit(0);
});
