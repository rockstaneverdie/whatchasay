// Live checks on real, legal websites with third-party players (TZ 1.1, M4b). They need the internet,
// so `scripts/e2e.mjs` runs them only when asked: `pnpm e2e live`.
// Sintel (Blender Foundation) is CC-BY; Wikimedia Commons plays it with video.js and community subtitles.
// The AI answers come from the local mock (scripts/mock-ai.mjs); nothing is sent to a real provider.
import { readFileSync } from 'node:fs';
import { Key } from 'selenium-webdriver';
import {
  clickMenuButton,
  httpJson,
  openMenu,
  probe,
  shadowFind,
  shadowFindAll,
  waitCard,
  waitFor,
} from './e2e-scenarios.mjs';

export const SINTEL = 'https://commons.wikimedia.org/wiki/File:Sintel_movie_4K.webm';

const HOST = 'subtext-overlay';

/** Facts about the page's players, without touching them. */
export const DESCRIBE_PAGE = `
  const videos = [...document.querySelectorAll('video')].map((v) => {
    const r = v.getBoundingClientRect();
    return {
      w: Math.round(r.width),
      h: Math.round(r.height),
      src: (v.currentSrc || v.src || '').replace(/^https?:\\/\\//, '').slice(0, 70),
      paused: v.paused,
      tracks: [...v.textTracks].map((t) => ({ kind: t.kind, lang: t.language, label: t.label, mode: t.mode })),
      parentClass: v.parentElement ? v.parentElement.className.slice(0, 60) : null,
    };
  });
  const host = document.querySelector('${HOST}');
  return {
    videos,
    overlay: !!host,
    overlayNextToPlayingVideo: !!host && !!host.parentElement && [...host.parentElement.querySelectorAll('video')].some((v) => !!v.currentSrc),
  };
`;

/** Same as the e2e hook call, but on any page (the hook exists on every page in the e2e build). */
async function hook(ctx, op, payload) {
  const res = await ctx.driver.executeAsyncScript(
    `
    const [op, payload, done] = arguments;
    const id = Math.random();
    const on = (e) => {
      if (e.data && e.data.type === 'subtext-e2e-result' && e.data.id === id) {
        removeEventListener('message', on);
        done(e.data);
      }
    };
    addEventListener('message', on);
    postMessage({ type: 'subtext-e2e', id, op, payload }, '*');
  `,
    op,
    payload,
  );
  if (res.error) throw new Error(`hook ${op}: ${res.error}`);
  return res.result;
}

/** Our active line and the page's own active cue, for a sync comparison. */
const COMPARE_ACTIVE = `
  const v = [...document.querySelectorAll('video')].find((x) => x.currentSrc);
  const track = [...v.textTracks].find((t) => t.mode !== 'disabled' && t.activeCues);
  const page = track && track.activeCues ? [...track.activeCues].map((c) => c.text.replace(/<[^>]+>/g, '').replace(/\\s+/g, ' ').trim()) : [];
  const ours = [...document.querySelector('${HOST}').shadowRoot.querySelectorAll('.panel .line.active .row')]
    .map((r) => r.textContent.replace(/\\s+/g, ' ').trim()).join(' ');
  return { t: v.currentTime, page, ours, trackMode: track ? track.mode : null };
`;

export const liveScenarios = {
  async 'live-commons-sintel'(ctx) {
    const { driver, By } = ctx;
    const out = {};
    await driver.get(SINTEL);
    await driver.wait(
      async () => driver.executeScript(`return !!document.querySelector('${HOST}')`),
      15000,
      'overlay on placeholder',
    );
    out.placeholder = await driver.executeScript(DESCRIBE_PAGE);

    // The page shows a poster; Play swaps in the real video.js player (FR-V2 on a live site).
    await driver.findElement(By.css('.mw-tmh-player')).click();
    await driver.wait(
      async () =>
        driver.executeScript(
          `return [...document.querySelectorAll('video')].some((v) => v.currentSrc && v.readyState > 1)`,
        ),
      30000,
      'real player did not start',
    );
    await ctx.sleep(2500);
    await driver.executeScript(`[...document.querySelectorAll('video')].forEach((v) => v.pause())`);
    out.player = await driver.executeScript(DESCRIBE_PAGE);
    await ctx.shot('live-commons-player');
    if (!out.player.overlayNextToPlayingVideo)
      throw new Error('overlay did not move to the real player: ' + JSON.stringify(out.player).slice(0, 400));

    // Settings for this run: Russian UI, the local mock AI.
    await hook(ctx, 'settings', {
      uiLang: 'ru',
      provider: 'openai-compat',
      openai: { baseUrl: 'http://localhost:5556/v1', model: 'ok' },
      panel: { compact: 'auto' },
    });

    // Launcher menu: the page's text tracks and the subtitle files video.js fetched.
    await openMenu(ctx);
    out.menu = await driver.executeScript(
      `return [...document.querySelector('${HOST}').shadowRoot.querySelectorAll('.menu .group')].map((g) => g.textContent.replace(/\\s+/g, ' ').trim().slice(0, 160))`,
    );
    await ctx.shot('live-commons-menu');
    const english = await driver.executeScript(
      `return [...document.querySelector('${HOST}').shadowRoot.querySelectorAll('.menu .group button')].find((b) => b.textContent.trim() === 'English (en)')?.textContent.trim()`,
    );
    if (!english) throw new Error(`no English page track in menu: ${JSON.stringify(out.menu)}`);
    await clickMenuButton(ctx, english);
    const imported = await waitFor(
      ctx,
      (p) => p.toast && p.toast.includes('Импортирована'),
      'import toast',
      20000,
    );
    const enCues = await driver.executeScript(`
      const v = [...document.querySelectorAll('video')].find((x) => x.currentSrc);
      const t = [...v.textTracks].find((t) => t.language === 'en');
      return [...t.cues].map((c) => [c.startTime, c.endTime]);`);
    out.imported = { item: english, toast: imported.toast, pageCues: enCues.length };

    // 898 px wide player → a 34 % panel would be 305 px < 320 px, so 7.7 switches to compact mode.
    const mid = (i) => (enCues[i][0] + enCues[i][1]) / 2;
    await driver.executeScript(
      `const v = [...document.querySelectorAll('video')].find((x) => x.currentSrc); v.pause(); v.currentTime = arguments[0];`,
      mid(3),
    );
    const compact = await waitFor(
      ctx,
      (p) => p.compact && p.active.length > 0,
      'compact bar on an active cue',
      8000,
    );
    out.compact = { active: compact.active };
    await ctx.shot('live-commons-compact');

    // Side panel forced on to check the karaoke panel, sync and explanations on the real player.
    await hook(ctx, 'settings', { panel: { compact: 'off' } });
    const panel = await waitFor(
      ctx,
      (p) => p.panel && p.lines === enCues.length,
      'side panel with every cue',
      8000,
    );
    out.panel = { lines: panel.lines };

    // Sync against the page's own cue timing while playing, across several cues.
    await driver.executeScript(
      `
      const v = [...document.querySelectorAll('video')].find((x) => x.currentSrc);
      v.currentTime = arguments[0]; return v.play();`,
      enCues[5][0] - 0.5,
    );
    const samples = [];
    for (let i = 0; i < 14; i++) {
      await ctx.sleep(600);
      samples.push(await driver.executeScript(COMPARE_ACTIVE));
    }
    const norm = (s) => s.toLowerCase().replace(/[^a-z]/g, '');
    const comparable = samples.filter((s) => s.page.length > 0);
    const agree = comparable.filter((s) => s.page.some((p) => norm(s.ours).includes(norm(p).slice(-15))));
    out.sync = { samples: samples.length, withPageCue: comparable.length, agree: agree.length };
    await ctx.shot('live-commons-playing');
    if (comparable.length === 0 || agree.length / comparable.length < 0.8) {
      throw new Error(`out of sync: ${JSON.stringify(samples.slice(0, 5))}`);
    }
    // Land on a spoken line for the explanation step.
    await driver.executeScript(
      `const v = [...document.querySelectorAll('video')].find((x) => x.currentSrc); v.currentTime = arguments[0]; return v.play();`,
      mid(6) - 0.4,
    );
    await ctx.sleep(500);

    // Explain a word: pause, card, Space resumes without the player toggling twice.
    const word = await shadowFind(ctx, '.panel .line.active .w');
    out.word = await word.getText();
    await word.click();
    const card = await waitCard(ctx, (c) => c.status === 'done', 'card on live site', 15000);
    const pausedAtCard = await driver.executeScript(
      `return [...document.querySelectorAll('video')].find((v) => v.currentSrc).paused`,
    );
    await ctx.shot('live-commons-card');
    const sent = (await httpJson('http://localhost:5556/stats')).lastBody.messages[1].content;
    await driver.actions().sendKeys(Key.SPACE).perform();
    await ctx.sleep(600);
    const afterSpace = await driver.executeScript(
      `return { paused: [...document.querySelectorAll('video')].find((v) => v.currentSrc).paused, card: !!document.querySelector('${HOST}').shadowRoot.querySelector('.card') }`,
    );
    out.explain = {
      pausedAtCard,
      cardStart: card.text.slice(0, 40),
      selectedInPrompt: /SELECTED: "[^"]+"/.test(sent),
      afterSpace,
    };
    if (!pausedAtCard || afterSpace.card || afterSpace.paused)
      throw new Error(`explain flow: ${JSON.stringify(out.explain)}`);

    // video.js fullscreen puts its wrapper in fullscreen; the panel must stay visible.
    const fsButton = await driver.findElements(By.css('.vjs-fullscreen-control'));
    if (fsButton.length) {
      await fsButton[0].click();
      await ctx.sleep(1500);
      out.fullscreen = await probe(ctx);
      await ctx.shot('live-commons-fullscreen');
      await driver.executeScript('return document.fullscreenElement && document.exitFullscreen()');
      await ctx.sleep(600);
      if (!out.fullscreen.fullscreen || !out.fullscreen.panel)
        throw new Error(`fullscreen: ${JSON.stringify(out.fullscreen)}`);
    } else {
      out.fullscreen = 'no fullscreen button found';
    }
    await driver.executeScript(`[...document.querySelectorAll('video')].forEach((v) => v.pause())`);

    // Subtitle files spotted by FR-S8 while video.js loaded them.
    await openMenu(ctx);
    out.sniffed = await driver.executeScript(
      `const g = [...document.querySelector('${HOST}').shadowRoot.querySelectorAll('.menu .group')].find((x) => x.textContent.includes('загруженные страницей'));
       return g ? [...g.querySelectorAll('button')].map((b) => b.textContent.trim()).slice(0, 6) : null;`,
    );
    await driver.actions().sendKeys(Key.ESCAPE).perform();
    void shadowFindAll;
    return out;
  },

  'live-embed-vimeo': (ctx) => liveEmbed(ctx, 'vimeo'),
  'live-embed-archive': (ctx) => liveEmbed(ctx, 'archive'),
};

/**
 * M4b on real third-party players in a cross-origin <iframe> (Big Buck Bunny, CC-BY): the overlay
 * mounts inside the provider's frame and hotkeys pressed in the embedding page reach it (FR-V5).
 * The subtitles are our invented sample file; only the mechanics are checked.
 */
async function liveEmbed(ctx, which) {
  const { driver, By } = ctx;
  const out = { embed: which };
  await driver.get(`${ctx.base}/players/live-embed.html?embed=${which}`);
  const frame = await driver.findElement(By.id('embed'));
  await driver.switchTo().frame(frame);
  const found = async (ms) =>
    driver
      .wait(async () => driver.executeScript(`return !!document.querySelector('${HOST}')`), ms)
      .then(() => true)
      .catch(() => false);
  if (!(await found(15000))) {
    // Some players create the <video> only after the first click on the poster.
    await driver.switchTo().defaultContent();
    await frame.click();
    await driver.switchTo().frame(frame);
    if (!(await found(20000))) {
      out.page = await driver.executeScript(DESCRIBE_PAGE);
      await driver.switchTo().defaultContent();
      await ctx.shot(`live-${which}-no-overlay`);
      throw new Error(`no overlay in the ${which} frame: ${JSON.stringify(out.page).slice(0, 500)}`);
    }
  }
  out.page = await driver.executeScript(DESCRIBE_PAGE);
  // Providers' CSP blocks fetches to localhost from their frame, so the file text comes from here.
  const srt = readFileSync(`${ctx.root}/test/fixtures/sample.srt`, 'utf8');
  const dropped = await driver.executeScript(
    `
    const host = document.querySelector('${HOST}');
    const v = [...host.parentElement.querySelectorAll('video')][0] || document.querySelector('video');
    const r = v.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.items.add(new File([arguments[0]], 'sample.srt'));
    const o = { dataTransfer: dt, clientX: r.left + r.width / 3, clientY: r.top + r.height / 2, bubbles: true, cancelable: true };
    v.dispatchEvent(new DragEvent('dragover', o));
    return !v.dispatchEvent(new DragEvent('drop', o));
  `,
    srt,
  );
  if (dropped !== true) throw new Error(`drop in the ${which} frame: ${dropped}`);
  const loaded = await waitFor(
    ctx,
    (p) => p.toast && p.toast.includes('Загружено'),
    'subtitles loaded in the frame',
    8000,
  );
  out.loaded = loaded.toast;
  out.liftedTo = await driver.executeScript(
    `const h = document.querySelector('${HOST}'); return h.parentElement ? (h.parentElement.id || h.parentElement.className || h.parentElement.tagName).toString().slice(0, 60) : null`,
  );

  // Hotkeys from the embedding page (focus outside the frame).
  await driver.switchTo().defaultContent();
  await driver.findElement(By.id('outside')).click();
  await ctx.sleep(400);
  await driver.actions().sendKeys(']').perform();
  await driver.switchTo().frame(frame);
  const offset = await waitFor(
    ctx,
    (p) => p.toast && p.toast.includes('+0.1'),
    'offset hotkey from the parent page',
    5000,
  );
  out.offsetFromParent = offset.toast;
  await driver.switchTo().defaultContent();
  await driver.actions().keyDown(Key.ALT).sendKeys('l').keyUp(Key.ALT).perform();
  await driver.switchTo().frame(frame);
  const hidden = await waitFor(ctx, (p) => !p.panel && !p.compact, 'Alt+L from the parent page', 5000);
  out.altL = { panelHidden: !hidden.panel };
  await driver.switchTo().defaultContent();
  await driver.actions().keyDown(Key.ALT).sendKeys('l').keyUp(Key.ALT).perform();
  const scrollY = await driver.executeScript('return window.scrollY');
  await ctx.sleep(500);
  await ctx.shot(`live-${which}`);
  out.parentScrollY = scrollY;
  return out;
}

/**
 * YouTube adapter (D-020) on Blender's own upload of Sintel (CC-BY). Checks that the video's
 * captions load by themselves, YouTube's caption layer hides, and a word click explains (mock AI).
 */
export const YT_SINTEL = 'https://www.youtube.com/watch?v=eRsGyueVLvQ';

liveScenarios['live-youtube-captions'] = async (ctx) => {
  const { driver } = ctx;
  await driver.get(YT_SINTEL);
  const out = {};
  // A consent or sign-in wall is the user's to accept; the test stops there instead of clicking it.
  await ctx.sleep(4000);
  out.url = (await driver.getCurrentUrl()).slice(0, 60);
  if (!out.url.includes('youtube.com/watch')) {
    await ctx.shot('live-youtube-blocked');
    throw new Error(`YouTube did not open the video page: ${out.url}`);
  }
  await hook(ctx, 'settings', {
    provider: 'custom',
    baseUrls: { custom: 'http://localhost:5556/v1' },
    models: { custom: 'ok' },
    sources: { youtubeAuto: true },
  });
  await driver.executeScript(
    `const v = document.querySelector('video'); if (v) { v.muted = true; v.play(); }`,
  );
  // Under WebDriver YouTube answers caption requests with an empty body (D-020), so either the panel
  // fills or the adapter says that YouTube returned nothing. Both prove the bridge → adapter path.
  out.outcome = await driver.wait(
    async () =>
      driver.executeScript(
        `const r = document.querySelector('${HOST}')?.shadowRoot;
        if (!r) return null;
        if (r.querySelectorAll('.line').length > 5) return 'loaded';
        return /YouTube (не отдал|returned no)/.test(r.textContent) ? 'empty-answer' : null;`,
      ),
    30000,
    'neither captions nor the empty-answer notice appeared',
  );
  if (out.outcome === 'empty-answer') {
    await ctx.shot('live-youtube-empty-answer');
    return out;
  }
  out.lines = await driver.executeScript(
    `return document.querySelector('${HOST}').shadowRoot.querySelectorAll('.line').length`,
  );
  out.nativeHidden = await driver.executeScript(
    `const c = document.querySelector('.ytp-caption-window-container'); return !c || getComputedStyle(c).display === 'none'`,
  );
  await ctx.sleep(1500);
  await ctx.shot('live-youtube-panel');
  // Click a word of the active line.
  await driver.executeScript(
    `const r = document.querySelector('${HOST}').shadowRoot; (r.querySelector('.line.active .w') || r.querySelector('.line .w')).click();`,
  );
  await waitCard(ctx, (c) => c.status === 'done', 'YouTube card', 10000);
  await ctx.sleep(1200);
  await ctx.shot('live-youtube-card');
  out.paused = await driver.executeScript(`return document.querySelector('video').paused`);
  return out;
};
