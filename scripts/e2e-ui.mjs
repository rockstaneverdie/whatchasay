// Extension pages (welcome, options, popup) in Chrome for Testing. WebDriver cannot open
// moz-extension:// pages (D-008), so these run only with `pnpm e2e:chrome`. The AI is the local mock.
const MOCK = 'http://localhost:5556/v1';

async function setStorage(ctx, values) {
  await ctx.driver.executeAsyncScript(
    `const [v, done] = arguments; chrome.storage.local.set(v).then(() => done(true));`,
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
    await driver.findElement(By.xpath("//button[.//span[text()='OpenAI-compatible']]")).click();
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
    await waitText(ctx, 'Сохранить');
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
