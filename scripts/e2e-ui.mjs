// Extension pages (welcome, options, popup) in Chrome for Testing. WebDriver cannot open
// moz-extension:// pages (D-008), so these run only with `pnpm e2e:chrome`. The AI is the local mock.
const MOCK = 'http://localhost:5556/v1';

/** Sets storage keys; `settings` is merged one level deep, like saveSettings does. */
async function setStorage(ctx, values) {
  await ctx.driver.executeAsyncScript(
    `let [v, done] = arguments;
    chrome.storage.local.get('settings').then(({ settings = {} }) => {
      if (v.settings) {
        const merged = { ...settings };
        for (const [k, x] of Object.entries(v.settings))
          merged[k] = x && typeof x === 'object' && !Array.isArray(x) ? { ...(settings[k] || {}), ...x } : x;
        v = { ...v, settings: merged };
      }
      return chrome.storage.local.set(v);
    }).then(() => done(true));`,
    values,
  );
}

async function clearStorage(ctx) {
  await ctx.driver.executeAsyncScript(
    `const [done] = arguments; chrome.storage.local.clear().then(() => done(true));`,
  );
}

async function waitText(ctx, text, ms = 8000) {
  await ctx.driver.wait(
    async () => (await ctx.driver.executeScript('return document.body.innerText')).includes(text),
    ms,
    `no "${text}" on the page`,
  );
}

async function themed(ctx, name, theme) {
  await setStorage(ctx, { settings: { theme, uiLang: 'ru' } });
  await ctx.driver.navigate().refresh();
  await ctx.sleep(400);
  await ctx.shot(`${name}-${theme}`);
}

export const uiScenarios = {
  async 'ui-welcome-connect-and-demo'(ctx) {
    if (ctx.browser !== 'chrome') return { skipped: 'extension pages need Chrome' };
    const { driver, By } = ctx;
    await driver.get(`${ctx.ext}/welcome.html`);
    await clearStorage(ctx);
    await driver.navigate().refresh();
    await waitText(ctx, 'Google Gemini');
    await ctx.shot('welcome-1-light');

    // "Another AI" → custom OpenAI-compatible server (the mock) → Check.
    await driver.findElement(By.css('details summary')).click();
    const custom = By.xpath(
      "//button[.//span[contains(@class,'name') and normalize-space()='OpenAI-compatible']]",
    );
    await driver.wait(ctx.until.elementLocated(custom), 5000, 'provider grid did not open');
    await driver.findElement(custom).click();
    const url = await driver.findElement(By.css('.card input[placeholder^="http"]'));
    await url.clear();
    await url.sendKeys(MOCK, '\t');
    await setStorage(ctx, { settings: { baseUrls: { custom: MOCK }, models: { custom: 'ok' } } });
    await driver
      .findElement(By.xpath("//div[@class and contains(@class,'card')]//button[text()='Проверить']"))
      .click();
    await waitText(ctx, 'Подключено');
    await ctx.shot('welcome-1-connected');

    await driver.findElement(By.xpath("//button[contains(., 'Дальше')]")).click();
    await waitText(ctx, 'Как вам объяснять?');
    await driver.findElement(By.xpath("//button[.//strong[text()='B2']]")).click();
    await ctx.shot('welcome-2-level');
    await driver.findElement(By.xpath("//button[contains(., 'Дальше')]")).click();
    await waitText(ctx, 'Кликните выделенное слово');
    await driver
      .findElement(By.xpath("//button[contains(@class,'hl') and contains(., 'Break a leg')]"))
      .click();
    await driver.wait(
      async () =>
        (await driver.executeScript(`return document.querySelector('.scene .card p')?.textContent ?? ''`))
          .length > 20,
      10000,
      'no explanation in the demo card',
    );
    await waitText(ctx, 'В словарь');
    await ctx.shot('welcome-3-demo');
    const stored = await driver.executeAsyncScript(
      `const [done] = arguments; chrome.storage.local.get('settings').then((r) => done(r.settings));`,
    );
    if (stored.level !== 'B2' || stored.provider !== 'custom') throw new Error(JSON.stringify(stored));
    return { level: stored.level, provider: stored.provider };
  },

  async 'ui-options-and-popup'(ctx) {
    if (ctx.browser !== 'chrome') return { skipped: 'extension pages need Chrome' };
    const { driver } = ctx;
    await driver.get(`${ctx.ext}/options.html#ai`);
    await waitText(ctx, 'Подключите нейросеть');
    await themed(ctx, 'options-ai', 'light');
    await themed(ctx, 'options-ai', 'dark');
    await driver.get(`${ctx.ext}/options.html#learning`);
    await themed(ctx, 'options-learning', 'light');
    await driver.get(`${ctx.ext}/popup.html`);
    await driver.manage().window().setRect({ width: 420, height: 640 });
    await themed(ctx, 'popup', 'light');
    await themed(ctx, 'popup', 'dark');
    await driver.manage().window().setRect({ width: 1400, height: 1000 });
    await setStorage(ctx, { settings: { theme: 'auto' } });
    return { shots: 6 };
  },
};

/**
 * Chrome Web Store screenshots, exactly 1280×800 (device metrics override), into store/screenshots/.
 * Run: pnpm build:e2e:chrome && node scripts/e2e.mjs --chrome ui-store
 */
uiScenarios['ui-store-shots'] = async (ctx) => {
  if (ctx.browser !== 'chrome') return { skipped: 'Chrome only' };
  const { driver } = ctx;
  const { mkdirSync, writeFileSync } = await import('node:fs');
  const { setupSample, setModel, shadowFindAll, waitCard } = await import('./e2e-scenarios.mjs');
  const dir = `${ctx.root}/store/screenshots`;
  mkdirSync(dir, { recursive: true });
  const metrics = (dark) =>
    Promise.all([
      driver.sendDevToolsCommand('Emulation.setDeviceMetricsOverride', {
        width: 1280,
        height: 800,
        deviceScaleFactor: 1,
        mobile: false,
      }),
      driver.sendDevToolsCommand('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }],
      }),
    ]);
  const save = async (name) => writeFileSync(`${dir}/${name}.png`, await driver.takeScreenshot(), 'base64');

  // 1. A video page: subtitles beside the video, a word explained.
  await metrics(true);
  await setModel(ctx, 'scene');
  await setupSample(ctx);
  // The fixture's own test controls stay out of the picture; the player fills the frame.
  await driver.executeScript(`
    document.querySelector('.links').style.display = 'none';
    document.getElementById('log').style.display = 'none';
    document.getElementById('clock').style.display = 'none';
    document.body.style.margin = '0';
    document.documentElement.style.overflow = 'hidden';
    Object.assign(document.getElementById('player').style, { position: 'fixed', inset: '0', width: '1280px', height: '800px', borderRadius: '0', margin: '0' });
    const v = document.querySelector('video'); v.pause(); v.currentTime = 18.5;
  `);
  await ctx.sleep(900);
  const words = await shadowFindAll(ctx, '.panel .line.active .w');
  await driver.actions().move({ origin: words[3] }).click().perform();
  await waitCard(ctx, (c) => c.status === 'done', 'card', 8000);
  await ctx.sleep(400);
  await save('1-explain-in-context');

  // 2. Welcome: connect an AI.
  await driver.get(`${ctx.ext}/welcome.html`);
  await metrics(false);
  // As a new user sees it: Gemini without a key yet.
  await setStorage(ctx, { settings: { theme: 'light', uiLang: 'ru', provider: 'gemini' } });
  await driver.navigate().refresh();
  await waitText(ctx, 'Google Gemini');
  await save('2-welcome-connect');

  // 3. Provider center.
  await driver.get(`${ctx.ext}/options.html#ai`);
  await waitText(ctx, 'Подключите нейросеть');
  await ctx.sleep(400);
  await save('3-providers');

  // 5. Demo scene, dark.
  await setStorage(ctx, { settings: { theme: 'dark', provider: 'custom', models: { custom: 'scene' } } });
  await driver.get(`${ctx.ext}/welcome.html`);
  await metrics(true);
  await waitText(ctx, 'Пробуем');
  await driver.executeScript(`[...document.querySelectorAll('.progress button')][2].click()`);
  await waitText(ctx, 'Кликните выделенное слово');
  await driver.executeScript(`document.querySelector('.scene .hl').click()`);
  await driver.wait(
    async () =>
      (await driver.executeScript(`return document.querySelector('.scene .card p')?.textContent ?? ''`))
        .length > 20,
    10000,
  );
  await driver.executeScript(`document.querySelector('.scene').scrollIntoView({ block: 'center' })`);
  await ctx.sleep(300);
  await driver.wait(
    async () => driver.executeScript("return !!document.querySelector('.scene .save')"),
    8000,
  );
  await save('5-demo-dark');
  await driver.executeScript("document.querySelector('.scene .save').click()");
  await ctx.sleep(500);

  // 4. Review (the phrase saved from the demo).
  await metrics(false);
  await setStorage(ctx, { settings: { theme: 'light' } });
  await driver.get(`${ctx.ext}/options.html#review`);
  await ctx.sleep(800);
  await save('4-review');

  await driver.sendDevToolsCommand('Emulation.clearDeviceMetricsOverride', {});
  await setStorage(ctx, { settings: { theme: 'auto' } });
  return { dir };
};
