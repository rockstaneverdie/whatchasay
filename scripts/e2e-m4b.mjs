// M4b scenarios (TZ 1.1, FR-V5…V10): third-party and embedded player patterns, all local.
import { Key } from 'selenium-webdriver';
import {
  clickMenuButton,
  dropFixture,
  e2eCall,
  httpJson,
  openMenu,
  probe,
  setModel,
  shadowFind,
  waitCard,
  waitFor,
} from './e2e-scenarios.mjs';

const HOST = 'subtext-overlay';

const hostIn = (ctx, timeout = 8000) =>
  ctx.driver.wait(
    async () => ctx.driver.executeScript(`return !!document.querySelector('${HOST}')`),
    timeout,
    'overlay',
  );

/** Facts about an overlay that lives inside a web component's shadow root. */
const SHADOW_PROBE = `
  const player = document.querySelector('fancy-player');
  const host = player && player.shadowRoot && player.shadowRoot.querySelector('${HOST}');
  if (!host) return null;
  const root = host.shadowRoot;
  const fs = player.shadowRoot.fullscreenElement;
  return {
    parent: host.parentElement && host.parentElement.id,
    lines: root.querySelectorAll('.line').length,
    panel: !!root.querySelector('.panel'),
    fullscreen: !!fs && fs.contains(host),
  };
`;

export const m4bScenarios = {
  /**
   * Like hdrezka: the film page holds the title, the player sits in a frame from another origin,
   * loads its default Russian file over XHR and draws the captions itself (no text track).
   */
  async 'm4b-drawn-subs-embed'(ctx) {
    const { driver, By } = ctx;
    let stage = 'setup';
    await e2eCall(ctx, 'settings', { sources: { autoPageTracks: true } });
    await setModel(ctx, 'ok');
    try {
      stage = 'open';
      await driver.get(`${ctx.base}/players/embed-site.html`);
      const frame = await driver.findElement(By.id('embed'));
      await driver.switchTo().frame(frame);
      await hostIn(ctx);
      // The English file next to rus.vtt is found and switched on by itself.
      stage = 'auto';
      const loaded = await waitFor(
        ctx,
        (q) => q.toast?.includes('eng.vtt'),
        'English page file switched on',
        10000,
      );
      stage = 'native';
      // The player's own captions change twice under ours, then get hidden.
      for (const t of [5, 8.5, 12]) {
        await driver.executeScript(
          `const v = document.querySelector('video'); v.currentTime = arguments[0]; v.dispatchEvent(new Event('timeupdate'));`,
          t,
        );
        await ctx.sleep(250);
      }
      const native = await driver.executeScript(
        `const s = document.getElementById('subs'); return { text: s.textContent, visibility: getComputedStyle(s).visibility }`,
      );
      if (!native.text) throw new Error('the fixture player drew no caption');
      if (native.visibility !== 'hidden')
        throw new Error(`player captions still visible: ${JSON.stringify(native)}`);
      stage = 'shot';
      // Firefox cannot take a screenshot from inside a cross-origin frame.
      await driver.switchTo().defaultContent();
      await ctx.shot('m4b-drawn-subs');
      await driver.switchTo().frame(frame);
      // The explanation knows the film by the title on the parent page.
      stage = 'card';
      const before = (await httpJson('http://localhost:5556/stats')).requests;
      await (await shadowFind(ctx, '.subs .line .w')).click();
      await waitCard(ctx, (c) => c.status === 'done', 'card in the player frame', 8000);
      const stats = await httpJson('http://localhost:5556/stats');
      const user = stats.lastBody?.messages?.at(-1)?.content ?? '';
      if (stats.requests <= before || !/Maple Street/.test(user))
        throw new Error(`the request did not name the film: ${user.slice(0, 300)}`);
      // A click anywhere but the card closes it.
      stage = 'outside-click';
      await driver
        .actions()
        .move({ origin: await driver.findElement(By.css('video')), x: -250, y: -160 })
        .click()
        .perform();
      await waitFor(ctx, (q) => !q.card, 'card closed by a click outside', 3000);
      return { toast: loaded.toast, native, film: /Also known as "Тихая улица"/.test(user) };
    } catch (e) {
      throw new Error(`${stage}: ${e.message}`, { cause: e });
    } finally {
      await driver.switchTo().defaultContent();
      await e2eCall(ctx, 'settings', { sources: { autoPageTracks: false } });
    }
  },

  async 'm4b-xorigin-hotkeys'(ctx) {
    const { driver, By } = ctx;
    await driver.get(`${ctx.base}/players/xorigin.html`);
    const frame = await driver.findElement(By.id('embed'));
    const topHasHost = await driver.executeScript(`return !!document.querySelector('${HOST}')`);
    await driver.switchTo().frame(frame);
    await hostIn(ctx);
    if ((await dropFixture(ctx, '/sample.srt', 'Maple.Street.S01E03.srt')) !== true)
      throw new Error('drop failed');
    await waitFor(ctx, (q) => q.lines === 29, 'track in the cross-origin frame');
    await driver.executeScript(`const v = document.querySelector('video'); v.pause(); v.currentTime = 20;`);
    await setModel(ctx, 'ok');

    // Focus in the parent page; hotkeys must still reach the frame (FR-V5).
    await driver.switchTo().defaultContent();
    await driver.findElement(By.id('outside')).click();
    await driver.actions().sendKeys(']').perform();
    await driver.switchTo().frame(frame);
    const offset = await waitFor(
      ctx,
      (q) => q.toast && q.toast.includes('+0.1'),
      'offset from the parent page',
    );
    await driver.switchTo().defaultContent();
    await driver.actions().keyDown(Key.ALT).sendKeys('l').keyUp(Key.ALT).perform();
    await driver.switchTo().frame(frame);
    await waitFor(ctx, (q) => !q.panel, 'Alt+L from the parent hides the panel');
    await driver.switchTo().defaultContent();
    await driver.actions().keyDown(Key.ALT).sendKeys('l').keyUp(Key.ALT).perform();
    await driver.switchTo().frame(frame);
    await waitFor(ctx, (q) => q.panel, 'Alt+L again shows it');

    // A card opened in the frame; Space pressed in the parent closes it and resumes.
    await driver.executeScript(`document.querySelector('video').currentTime = 14.4`);
    await driver.sleep(300);
    await (await shadowFind(ctx, '.panel .line.active .w')).click();
    await waitCard(ctx, (c) => c.status === 'done', 'card in the frame', 8000);
    await driver.switchTo().defaultContent();
    await driver.findElement(By.id('outside')).click();
    await ctx.sleep(300);
    await driver.actions().sendKeys(Key.SPACE).perform();
    await ctx.sleep(700);
    const scrollY = await driver.executeScript('return window.scrollY');
    await driver.switchTo().frame(frame);
    const after = await driver.executeScript(
      `return { paused: document.querySelector('video').paused, card: !!document.querySelector('${HOST}').shadowRoot.querySelector('.card') }`,
    );
    await driver.executeScript(`document.querySelector('video').pause()`);
    await driver.switchTo().defaultContent();
    await ctx.shot('m4b-xorigin');
    if (topHasHost) throw new Error('no overlay expected in the parent page');
    if (after.card || after.paused) throw new Error(`Space from parent: ${JSON.stringify(after)}`);
    if (scrollY !== 0) throw new Error(`the parent page scrolled (${scrollY}px): Space was not swallowed`);
    return { offset: offset.toast, spaceFromParent: after, parentScrollY: scrollY };
  },

  async 'm4b-shadow-dom-player'(ctx) {
    const { driver } = ctx;
    // 880 px player: a 34 % panel would be < 320 px, so 7.7 picks compact mode; check the side panel here.
    await e2eCall(ctx, 'settings', { panel: { compact: 'off' } });
    await driver.get(`${ctx.base}/players/shadow-player.html`);
    await driver.wait(
      async () => driver.executeScript(SHADOW_PROBE),
      8000,
      'overlay inside the open shadow root',
    );
    const dropped = await driver.executeAsyncScript(`
      const done = arguments[0];
      fetch('/sample.srt').then((r) => r.arrayBuffer()).then((buf) => {
        const v = document.querySelector('fancy-player').shadowRoot.querySelector('video');
        const r = v.getBoundingClientRect();
        const dt = new DataTransfer();
        dt.items.add(new File([buf], 'Maple.Street.S01E03.srt'));
        const o = { dataTransfer: dt, clientX: r.left + 100, clientY: r.top + 100, bubbles: true, cancelable: true, composed: true };
        v.dispatchEvent(new DragEvent('dragover', o));
        done(!v.dispatchEvent(new DragEvent('drop', o)));
      });
    `);
    if (!dropped) throw new Error('drop inside the shadow root was not handled');
    await driver.wait(
      async () => (await driver.executeScript(SHADOW_PROBE))?.lines === 29,
      6000,
      'panel with 29 lines',
    );
    // The component's own fullscreen targets an element inside its shadow root.
    const fsButton = await driver.executeScript(
      `return document.querySelector('fancy-player').shadowRoot.getElementById('wc-fs')`,
    );
    await fsButton.click();
    await ctx.sleep(1200);
    const fs = await driver.executeScript(SHADOW_PROBE);
    await ctx.shot('m4b-shadow-fullscreen');
    await driver.executeScript('return document.fullscreenElement && document.exitFullscreen()');
    await ctx.sleep(500);
    await e2eCall(ctx, 'settings', { panel: { compact: 'auto' } });
    if (!fs.fullscreen || !fs.panel) throw new Error(`fullscreen: ${JSON.stringify(fs)}`);
    return fs;
  },

  async 'm4b-closed-shadow-player'(ctx) {
    const { driver } = ctx;
    await driver.get(`${ctx.base}/players/closed-player.html`);
    await ctx.sleep(2500);
    const host = await driver.executeScript(`return !!document.querySelector('${HOST}')`);
    const logs = (await e2eCall(ctx, 'logs')).result.filter((l) => l.startsWith('error'));
    if (host) throw new Error('mounted into a closed player');
    if (logs.length) throw new Error(`errors: ${logs.join(' | ')}`);
    return { mounted: false, errors: 0 };
  },

  async 'm4b-layered-player'(ctx) {
    const { driver, By } = ctx;
    await setModel(ctx, 'ok');
    await driver.get(`${ctx.base}/players/layered-player.html`);
    await hostIn(ctx);
    // FR-V7: the click catcher covers the media box, so the overlay must move up to #player.
    await driver.wait(
      async () =>
        driver
          .executeScript(`return document.querySelector('${HOST}').parentElement.id`)
          .then((id) => id === 'player'),
      4000,
      'overlay was not lifted above the click catcher',
    );
    if ((await dropFixture(ctx, '/sample.srt', 'Maple.Street.S01E03.srt')) !== true)
      throw new Error('drop failed');
    await waitFor(ctx, (q) => q.lines === 29, 'panel');
    await driver.executeScript(`document.querySelector('video').currentTime = 14.4`);
    await ctx.sleep(300);
    // Launcher reachable (WebDriver refuses to click obscured elements).
    await openMenu(ctx);
    await driver.actions().sendKeys(Key.ESCAPE).perform();
    await (await shadowFind(ctx, '.panel .line.active .w')).click();
    await waitCard(ctx, (c) => c.status === 'done', 'card', 8000);
    const togglesAtCard = await driver.executeScript('return window.siteToggles');
    // FR-V8: the page listens to Space on window in the capture phase; ours runs first.
    await driver.actions().sendKeys(Key.SPACE).perform();
    await ctx.sleep(500);
    const afterSpace = await driver.executeScript(
      `return { paused: document.querySelector('video').paused, toggles: window.siteToggles, card: !!document.querySelector('${HOST}').shadowRoot.querySelector('.card') }`,
    );
    await driver.executeScript(`document.querySelector('video').pause()`);
    // FR-V10: our fullscreen takes the lifted container, so the panel comes along.
    await openMenu(ctx);
    await clickMenuButton(ctx, 'Полный экран с субтитрами');
    await ctx.sleep(1200);
    const fs = await driver.executeScript(
      `return { id: document.fullscreenElement && document.fullscreenElement.id, panel: !!document.querySelector('${HOST}').shadowRoot.querySelector('.panel') }`,
    );
    await ctx.shot('m4b-layered-fullscreen');
    await driver.executeScript('return document.fullscreenElement && document.exitFullscreen()');
    await ctx.sleep(500);
    void By;
    if (togglesAtCard !== 0) throw new Error(`click reached the site's catcher (${togglesAtCard})`);
    if (afterSpace.toggles !== 0 || afterSpace.card || afterSpace.paused)
      throw new Error(`Space: ${JSON.stringify(afterSpace)}`);
    if (fs.id !== 'player' || !fs.panel) throw new Error(`fullscreen: ${JSON.stringify(fs)}`);
    return { lifted: 'player', afterSpace, fullscreen: fs };
  },

  async 'm4b-same-element-new-episode'(ctx) {
    const { driver, By } = ctx;
    // blob: source swapped in the same <video> (FR-V9).
    await driver.get(`${ctx.base}/player.html?blob=1`);
    await driver.wait(
      async () =>
        driver.executeScript(`return document.querySelector('video').currentSrc.startsWith('blob:')`),
      8000,
    );
    await hostIn(ctx);
    await ctx.sleep(500);
    await dropFixture(ctx, '/sample.srt', 'Maple.Street.S01E03.srt');
    await waitFor(ctx, (q) => q.lines === 29, 'track on a blob: source');
    await driver.findElement(By.id('next-blob')).click();
    const blob = await waitFor(ctx, (q) => q.lines === 0, 'track reset after the blob swap', 6000);

    // URL change without touching the <video> (SPA navigation).
    await driver.get(`${ctx.base}/player.html?pushstate=1`);
    await hostIn(ctx);
    await ctx.sleep(500);
    await dropFixture(ctx, '/sample.srt', 'Maple.Street.S01E03.srt');
    await waitFor(ctx, (q) => q.lines === 29, 'track before navigation');
    await driver.findElement(By.id('next-url')).click();
    const url = await waitFor(ctx, (q) => q.lines === 0, 'track reset after the URL change', 6000);
    return { blobToast: blob.toast, urlToast: url.toast };
  },

  async 'm4b-video-element-fullscreen-hint'(ctx) {
    const { driver, By } = ctx;
    await driver.get(`${ctx.base}/player.html`);
    await hostIn(ctx);
    await waitFor(ctx, (q) => q.lines === 29, 'restored track', 8000).catch(async () => {
      await dropFixture(ctx, '/sample.srt', 'Maple.Street.S01E03.srt');
      return waitFor(ctx, (q) => q.lines === 29, 'track');
    });
    await driver.findElement(By.id('fs-video')).click();
    await ctx.sleep(1000);
    const videoFs = await driver.executeScript(
      `return document.fullscreenElement === document.querySelector('video')`,
    );
    await driver.executeScript('return document.exitFullscreen()');
    const hint = await waitFor(
      ctx,
      (q) => q.toast && q.toast.includes('обычном полноэкранном'),
      'hint after video fullscreen',
      4000,
    );
    const button = await shadowFind(ctx, '.toast button');
    await button.click();
    await ctx.sleep(1200);
    const ours = await probe(ctx);
    await ctx.shot('m4b-own-fullscreen');
    await driver.executeScript('return document.fullscreenElement && document.exitFullscreen()');
    await ctx.sleep(500);
    if (!videoFs) throw new Error('the fixture did not enter video fullscreen');
    if (!ours.fullscreen || !ours.panel) throw new Error(`own fullscreen: ${JSON.stringify(ours)}`);
    return { hint: hint.toast, ownFullscreen: { panel: ours.panel, rect: ours.rect } };
  },
  async 'm4b-custom-tag-player'(ctx) {
    const { driver, By } = ctx;
    await setModel(ctx, 'ok');
    await e2eCall(ctx, 'settings', { panel: { compact: 'off' } });
    await driver.get(`${ctx.base}/players/custom-tag-player.html`);
    // preload="none" on a blob: source: no metadata yet, but the box is a player (FR-V1).
    await hostIn(ctx);
    const before = await driver.executeScript(
      `const v = document.querySelector('video'); return { readyState: v.readyState, blob: v.src.startsWith('blob:'), duration: String(v.duration) }`,
    );
    // FR-V7: the catcher and the empty frame lie over the picture; our launcher and panel spots must
    // hit the overlay, wherever it ended up (WebDriver clicks below also refuse obscured elements).
    await ctx.sleep(600);
    const onTop = await driver.executeScript(`
      const host = document.querySelector('${HOST}');
      const r = document.querySelector('video').getBoundingClientRect();
      const hit = (x, y) => document.elementFromPoint(x, y) === host;
      host.style.setProperty('pointer-events', 'auto', 'important');
      const out = {
        parent: host.parentElement.id || host.parentElement.tagName.toLowerCase(),
        launcher: hit(r.left + 30, r.top + 30),
        panel: hit(r.right - 60, r.top + r.height * 0.4),
      };
      host.style.setProperty('pointer-events', 'none', 'important');
      return out;
    `);
    if ((await dropFixture(ctx, '/sample.srt', 'Maple.Street.S01E03.srt')) !== true)
      throw new Error('drop failed');
    await waitFor(ctx, (q) => q.lines === 29, 'panel');

    // Started through the site's own catcher, then paused.
    await driver.findElement(By.id('pjs-catcher')).click();
    await driver.wait(
      async () => driver.executeScript(`return !document.querySelector('video').paused`),
      4000,
      'site play',
    );
    const playing = await driver.executeScript(
      `const v = document.querySelector('video'); v.pause(); v.currentTime = 14.4; return { readyState: v.readyState, duration: Math.round(v.duration) }`,
    );
    await ctx.sleep(400);
    const keysBefore = await driver.executeScript('return window.siteKeys');

    // The site's own keys still work when we have nothing to do with them.
    await driver.findElement(By.id('outside')).click();
    await driver.actions().sendKeys(Key.ARROW_RIGHT).perform();
    await ctx.sleep(300);
    const seek = await driver.executeScript(
      `return { keys: window.siteKeys, t: Math.round(document.querySelector('video').currentTime) }`,
    );
    await driver.executeScript(`document.querySelector('video').currentTime = 14.4`);
    await ctx.sleep(300);

    // Ours: offset, card, Space that resumes without reaching the site's document handler.
    await driver.actions().sendKeys(']').perform();
    const offset = await waitFor(ctx, (q) => q.toast && q.toast.includes('+0.1'), 'offset toast');
    await openMenu(ctx);
    await driver.actions().sendKeys(Key.ESCAPE).perform();
    const togglesBefore = await driver.executeScript('return window.siteToggles');
    await (await shadowFind(ctx, '.panel .line.active .w')).click();
    await waitCard(ctx, (c) => c.status === 'done', 'card', 8000);
    await driver.actions().sendKeys(Key.SPACE).perform();
    await ctx.sleep(500);
    const afterSpace = await driver.executeScript(
      `return { paused: document.querySelector('video').paused, keys: window.siteKeys, toggles: window.siteToggles, card: !!document.querySelector('${HOST}').shadowRoot.querySelector('.card') }`,
    );
    await driver.executeScript(`document.querySelector('video').pause()`);

    // The site's fullscreen button makes its player box fullscreen: our panel must be inside.
    await driver.findElement(By.id('pjs-fs')).click();
    await ctx.sleep(1200);
    const fs = await probe(ctx);
    await ctx.shot('m4b-custom-tag-fullscreen');
    await driver.executeScript('return document.fullscreenElement && document.exitFullscreen()');
    await ctx.sleep(500);

    // Reload: a new blob: URL every time, the page is the same, so the track comes back.
    await driver.navigate().refresh();
    await hostIn(ctx);
    const restored = await waitFor(ctx, (q) => q.lines === 29, 'track restored after reload', 8000);

    // Next episode in the same <video> (new blob: URL).
    await driver.findElement(By.id('pjs-ep2')).click();
    const episode = await waitFor(ctx, (q) => q.lines === 0, 'track reset on the next episode', 8000);
    await e2eCall(ctx, 'settings', { panel: { compact: 'auto' } });
    const logs = (await e2eCall(ctx, 'logs')).result.filter((l) => l.startsWith('error'));

    // preload=none: Firefox stays at HAVE_NOTHING, Chrome reads the blob's metadata; neither has data.
    if (!before.blob || before.readyState > 1) throw new Error(`fixture state: ${JSON.stringify(before)}`);
    if (!onTop.launcher || !onTop.panel)
      throw new Error(`overlay under the player's layers: ${JSON.stringify(onTop)}`);
    if (seek.keys !== keysBefore + 1 || seek.t < 24)
      throw new Error(`site arrow key: ${JSON.stringify(seek)}`);
    if (
      afterSpace.keys !== seek.keys ||
      afterSpace.toggles !== togglesBefore ||
      afterSpace.card ||
      afterSpace.paused
    )
      throw new Error(`Space: ${JSON.stringify(afterSpace)}`);
    if (!fs.fullscreen || !fs.panel) throw new Error(`fullscreen: ${JSON.stringify(fs)}`);
    if (logs.length) throw new Error(`errors: ${logs.join(' | ')}`);
    return {
      before,
      onTop,
      playing,
      siteSeek: seek,
      offset: offset.toast,
      afterSpace,
      fullscreen: fs.fullscreen,
      restored: restored.lines,
      episodeToast: episode.toast,
    };
  },

  async 'm4b-custom-tag-blank-frame'(ctx) {
    return customTagInFrame(ctx, 'blank');
  },

  async 'm4b-custom-tag-srcdoc-frame'(ctx) {
    return customTagInFrame(ctx, 'srcdoc');
  },
};

/** The same player built inside an iframe that has no URL of its own (about:blank / about:srcdoc). */
async function customTagInFrame(ctx, mode) {
  const { driver, By } = ctx;
  await e2eCall(ctx, 'settings', { panel: { compact: 'off' } });
  await driver.get(`${ctx.base}/players/custom-tag-player.html?frame=${mode}`);
  const outer = await driver.findElement(By.id('outer'));
  await driver.switchTo().frame(outer);
  try {
    await hostIn(ctx);
  } catch {
    const info = await driver.executeScript(
      'return { url: location.href, videos: document.querySelectorAll("video").length }',
    );
    await driver.switchTo().defaultContent();
    throw new Error(`no overlay in the ${mode} frame: ${JSON.stringify(info)}`);
  }
  if ((await dropFixture(ctx, '/sample.srt', 'Maple.Street.S01E03.srt')) !== true)
    throw new Error('drop failed');
  await waitFor(ctx, (q) => q.lines === 29, 'panel in the frame');
  await driver.executeScript(`document.querySelector('video').currentTime = 20`);

  // FR-V5: focus in the parent page; the offset key must reach the frame.
  await driver.switchTo().defaultContent();
  await driver.findElement(By.id('outside')).click();
  await driver.actions().sendKeys(']').perform();
  await driver.switchTo().frame(outer);
  const offset = await waitFor(
    ctx,
    (q) => q.toast && q.toast.includes('+0.1'),
    'offset from the parent page',
  );

  // The track is filed under the page, not under "about:blank": a reload restores it.
  await driver.switchTo().defaultContent();
  await driver.navigate().refresh();
  await driver.switchTo().frame(await driver.findElement(By.id('outer')));
  await hostIn(ctx);
  const restored = await waitFor(ctx, (q) => q.lines === 29, 'track restored in the frame', 8000);
  await driver.switchTo().defaultContent();
  await ctx.shot(`m4b-custom-tag-${mode}`);
  await e2eCall(ctx, 'settings', { panel: { compact: 'auto' } });
  return { mode, offset: offset.toast, restored: restored.lines };
}
