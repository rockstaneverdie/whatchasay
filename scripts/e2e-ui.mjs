// Extension pages (welcome, options, popup) in Chrome for Testing. WebDriver cannot open
// moz-extension:// pages (D-008), so these run only with `pnpm e2e:chrome`. The AI is the local mock.
const MOCK = 'http://localhost:5556/v1';

/** Puts the side layout back on the fixture page via the e2e hook (extension storage is not reachable there). */
async function setStorageOnPage(ctx) {
  const { e2eCall } = await import('./e2e-scenarios.mjs');
  await e2eCall(ctx, 'settings', { panel: { layout: 'side' } });
}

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
    // Step 1: choose an AI; Gemini is the recommended one.
    await waitText(ctx, 'Выберите нейросеть');
    await waitText(ctx, 'Рекомендуем · бесплатно');
    await ctx.shot('welcome-1-pick');
    await driver.findElement(By.css('.featured')).click();

    // Step 2: the animated how-to plays above the Gemini card.
    await waitText(ctx, 'Подключите Google Gemini');
    await driver.wait(ctx.until.elementLocated(By.css('.guide .view.s1')), 6000, 'the guide did not play');
    await ctx.sleep(2000);
    await ctx.shot('welcome-2-guide');
    // Focusing the key field turns the mascot away without a word: "no peeking".
    await driver.findElement(By.css('input.key')).click();
    await driver.wait(
      async () => driver.executeScript("return !!document.querySelector('.intro .turned')"),
      4000,
      'the mascot did not turn away',
    );
    await ctx.sleep(500);
    await ctx.shot('welcome-2-peek');

    // Back, and another AI: the custom OpenAI-compatible server (the mock).
    await driver.findElement(By.xpath("//button[contains(., 'Назад')]")).click();
    await driver
      .findElement(
        By.xpath("//button[contains(@class,'choice')][.//span[normalize-space()='OpenAI-compatible']]"),
      )
      .click();
    const url = await driver.findElement(By.css('.card input[placeholder^="http"]'));
    await url.clear();
    await url.sendKeys(MOCK, '\t');
    await setStorage(ctx, { settings: { baseUrls: { custom: MOCK }, models: { custom: 'ok' } } });
    await driver.findElement(By.xpath("//div[contains(@class,'card')]//button[text()='Проверить']")).click();
    await waitText(ctx, '✓ Подключено');
    await driver.findElement(By.xpath("//button[contains(., 'Дальше')]")).click();

    // Step 3: the demo; OpenSubtitles stays folded away.
    await waitText(ctx, 'Нажмите на выделенную фразу');
    await ctx.shot('welcome-3-try');
    const osOpen = await driver.executeScript("return document.querySelector('details.extra').open");
    if (osOpen) throw new Error('OpenSubtitles should be folded away');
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
    if (stored.provider !== 'custom') throw new Error(JSON.stringify(stored));
    return { provider: stored.provider };
  },

  async 'ui-options-and-popup'(ctx) {
    if (ctx.browser !== 'chrome') return { skipped: 'extension pages need Chrome' };
    const { driver } = ctx;
    await driver.get(`${ctx.ext}/options.html#ai`);
    await setStorage(ctx, {
      settings: { provider: 'custom', baseUrls: { custom: MOCK }, models: { custom: 'ok' } },
    });
    await driver.navigate().refresh();
    await waitText(ctx, 'Подключите нейросеть');
    await themed(ctx, 'options-ai', 'light');
    await themed(ctx, 'options-ai', 'dark');
    // After a check: a small face beside the plain result, no speech.
    await setStorage(ctx, { settings: { theme: 'light' } });
    await driver
      .findElement(ctx.By.xpath("//div[contains(@class,'card')]//button[text()='Проверить']"))
      .click();
    await waitText(ctx, '✓ Подключено');
    await ctx.sleep(500);
    await ctx.shot('options-ai-check');
    await driver.get(`${ctx.ext}/options.html#learning`);
    await themed(ctx, 'options-learning', 'light');
    await driver.get(`${ctx.ext}/options.html#look`);
    await setStorage(ctx, { settings: { panel: { layout: 'bottom' } } });
    await themed(ctx, 'options-look', 'light');
    await driver.get(`${ctx.ext}/popup.html`);
    await driver.manage().window().setRect({ width: 420, height: 640 });
    await themed(ctx, 'popup', 'light');
    await themed(ctx, 'popup', 'dark');
    await driver.manage().window().setRect({ width: 1400, height: 1000 });
    await setStorage(ctx, { settings: { theme: 'auto', panel: { layout: 'side' } } });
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
  // Loaded in the side layout (setupSample counts panel lines), then shown as the default bottom subtitles.
  await setStorageOnPage(ctx);
  await setupSample(ctx);
  const { e2eCall } = await import('./e2e-scenarios.mjs');
  await e2eCall(ctx, 'settings', { panel: { layout: 'bottom' } });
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
  await driver.wait(
    async () =>
      driver.executeScript(
        "return !!document.querySelector('subtext-overlay').shadowRoot.querySelector('.subs .w')",
      ),
    5000,
  );
  const words = await shadowFindAll(ctx, '.subs .w');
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
  await waitText(ctx, 'Выберите нейросеть');
  await driver.findElement(ctx.By.css('.featured')).click();
  await driver.wait(ctx.until.elementLocated(ctx.By.css('.guide .view.s1')), 6000);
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
  await waitText(ctx, 'Нажмите на выделенную фразу');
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
  await setStorage(ctx, { settings: { theme: 'auto', panel: { layout: 'side' } } });
  return { dir };
};

/** Frames of the welcome introduction (mascot "hello" + wordmark), for review and a GIF. */
uiScenarios['ui-mascot-frames'] = async (ctx) => {
  if (ctx.browser !== 'chrome') return { skipped: 'Chrome only' };
  const { driver } = ctx;
  await driver.get(`${ctx.ext}/welcome.html`);
  await clearStorage(ctx);
  await setStorage(ctx, { settings: { theme: 'light', uiLang: 'ru' } });
  await driver.navigate().refresh();
  const frames = [];
  const t0 = Date.now();
  for (let i = 0; i < 16; i++) {
    const name = `mascot-hello-${String(i).padStart(2, '0')}`;
    await ctx.shot(name);
    frames.push(Date.now() - t0);
    await ctx.sleep(180);
  }
  return { frames: frames.length, ms: frames.at(-1) };
};

/** brand/preview.png: the logo, the mascot's moods and the colours, rendered from the real components. */
uiScenarios['ui-brand-preview'] = async (ctx) => {
  if (ctx.browser !== 'chrome') return { skipped: 'Chrome only' };
  const { driver } = ctx;
  const { readFileSync, writeFileSync } = await import('node:fs');
  const logo = (c) =>
    readFileSync(
      `${ctx.root}/brand/logo-horizontal-${c === 'black' ? 'color' : 'color-dark'}.svg`,
      'utf8',
    ).replace(/width="\d+" height="\d+"/, 'style="height:56px;width:auto;max-width:100%"');
  await driver.get(`${ctx.ext}/welcome.html`);
  await driver.sendDevToolsCommand('Emulation.setDeviceMetricsOverride', {
    width: 1400,
    height: 520,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await driver.executeScript(
    `const [black, white] = arguments;
    document.documentElement.style.overflow = 'hidden'; document.body.innerHTML = '<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);height:520px;overflow:hidden;font-family:Nunito">' +
      '<div style="background:#fff;padding:56px;display:grid;gap:40px;align-content:center">' + black + '<div id="moods-l" style="display:flex;flex-wrap:wrap;gap:14px"></div></div>' +
      '<div style="background:#100d0f;color:#fff;padding:56px;display:grid;gap:40px;align-content:center">' + white + '<div style="display:flex;gap:12px">' +
      '<span style="background:#ff3d71;color:#2b0512;padding:6px 14px;border-radius:999px;font-weight:800">#FF3D71</span>' +
      '<span style="background:#fff;color:#161214;padding:6px 14px;border-radius:999px;font-weight:800">Nunito ExtraBold</span></div></div></div>';`,
    logo('black'),
    logo('white'),
  );
  // The moods, drawn from the pose data the extension uses.
  const { execSync } = await import('node:child_process');
  const svgs = JSON.parse(execSync('pnpm exec tsx scripts/mood-svgs.ts', { cwd: ctx.root }).toString());
  await driver.executeScript(`document.getElementById('moods-l').innerHTML = arguments[0]`, svgs.join(''));
  await ctx.sleep(400);
  writeFileSync(`${ctx.root}/brand/preview.png`, await driver.takeScreenshot(), 'base64');
  await driver.sendDevToolsCommand('Emulation.clearDeviceMetricsOverride', {});
  return { written: 'brand/preview.png', moods: svgs.length };
};
