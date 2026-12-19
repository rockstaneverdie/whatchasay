<script lang="ts">
  import { onMount } from 'svelte';
  import { getProvider } from '../../core/ai/catalog';
  import type { ConnectionStatus, TestResult } from '../../core/ai/connection';
  import { formatHotkey } from '../../core/player/hotkeys';
  import { sendBg } from '../../core/messaging/types';
  import { saveSecrets } from '../../core/storage/secrets';
  import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings } from '../../core/storage/settings';
  import { pageT, type PageKey } from '../../i18n/pages';
  import Logo from '../../ui/brand/Logo.svelte';
  import Mascot from '../../ui/brand/Mascot.svelte';
  import { checkMood, levelMood } from '../../ui/brand/moods';
  import Wordmark from '../../ui/brand/Wordmark.svelte';
  import DemoScene from '../../ui/pages/DemoScene.svelte';
  import ProviderHub from '../../ui/pages/ProviderHub.svelte';
  import ProviderTile from '../../ui/pages/ProviderTile.svelte';
  import { applyPageTheme } from '../../ui/pages/theme';

  const STEPS = ['ai', 'level', 'try'] as const;
  const LEVELS = ['A2', 'B1', 'B2', 'C1'] as const;
  const gemini = getProvider('gemini');

  let settings = $state<Settings>(structuredClone(DEFAULT_SETTINGS));
  let loaded = $state(false);
  let step = $state(0);
  let status = $state<ConnectionStatus | null>(null);
  let key = $state('');
  let checking = $state(false);
  let check = $state<TestResult | null>(null);
  let showOthers = $state(false);

  const t = (k: PageKey, params?: Record<string, string | number>) => pageT(settings.uiLang, k, params);
  // A saved model means a check succeeded; a stored key alone proves nothing.
  const connected = $derived(!!status?.configured && !!status?.model);
  let hubState = $state<'idle' | 'checking' | 'ok' | 'error'>('idle');
  let demoState = $state<'idle' | 'loading' | 'done' | 'saved' | 'error'>('idle');

  /** What the page's one mascot feels: the key check, the chosen level, the demo answer. */
  const buddyMood = $derived.by(() => {
    if (step === 0) {
      const s = checking ? 'checking' : check ? (check.ok ? 'ok' : 'error') : hubState;
      if (s === 'idle') return connected ? 'happy' : 'hello';
      return checkMood(s, connected);
    }
    if (step === 1) return levelMood(settings.level);
    if (demoState === 'idle') return connected ? 'curious' : 'oops';
    return demoState === 'loading'
      ? 'think'
      : demoState === 'done'
        ? 'aha'
        : demoState === 'saved'
          ? 'happy'
          : 'oops';
  });

  onMount(async () => {
    settings = await loadSettings();
    applyPageTheme(settings.theme, settings.uiLang);
    await refresh();
    loaded = true;
  });

  $effect(() => {
    document.title = `WhatchaSay? — ${t('wel.step.ai')}`;
  });

  async function refresh() {
    status = await sendBg({ type: 'provider/status' }).catch(() => null);
  }

  async function checkGemini() {
    const k = key.trim();
    if (!k) return;
    checking = true;
    check = null;
    await saveSecrets({ keys: { gemini: k } });
    check = await sendBg({ type: 'provider/test', id: 'gemini', activate: true }).catch(
      (e: unknown): TestResult => ({ ok: false, code: 'unknown', message: String(e) }),
    );
    checking = false;
    settings = await loadSettings();
    await refresh();
  }

  function onPaste() {
    setTimeout(() => void checkGemini(), 0);
  }

  async function set(patch: Parameters<typeof saveSettings>[0]) {
    settings = await saveSettings(patch);
    applyPageTheme(settings.theme, settings.uiLang);
  }

  function geminiError(r: Extract<TestResult, { ok: false }>): string {
    const map: Record<string, PageKey> = {
      'bad-key': 'conn.err.bad-key',
      'rate-limit': 'conn.err.rate-limit',
      network: 'conn.err.network',
      timeout: 'conn.err.timeout',
      'bad-model': 'conn.err.bad-model',
      server: 'conn.err.server',
      'no-key': 'conn.err.no-key',
    };
    return map[r.code] ? t(map[r.code]!) : t('conn.err.other', { msg: r.message || r.code });
  }

  const secs = (ms: number) =>
    (ms / 1000).toLocaleString(settings.uiLang === 'ru' ? 'ru-RU' : 'en-US', { maximumFractionDigits: 1 });
</script>

<div class="page">
  <header>
    {#if step > 0}<Logo class="logo" label="WhatchaSay?" />{:else}<span></span>{/if}
    <div class="lang" role="group" aria-label="Language">
      <button type="button" class:on={settings.uiLang === 'ru'} onclick={() => set({ uiLang: 'ru' })}
        >RU</button
      >
      <button type="button" class:on={settings.uiLang === 'en'} onclick={() => set({ uiLang: 'en' })}
        >EN</button
      >
    </div>
  </header>

  <div class="stage">
    <!-- The one mascot of this page: it reacts to every step instead of a mascot per card. -->
    <aside class="buddy">
      <div class="buddy-circle" class:small={step > 0}>
        <Mascot mood={buddyMood} size={step === 0 ? 190 : 150} follow react sparks label="WhatchaSay?" />
      </div>
    </aside>
    <div class="content">
      {#if step === 0}
        <section class="hero">
          <p class="brandline"><Wordmark /></p>
          <h1>{t('wel.title')}</h1>
          <p class="lead">{t('wel.lead')}</p>
        </section>
      {/if}

      <ol class="progress" aria-label="steps">
        {#each STEPS as s, i (s)}
          <li class:on={i === step} class:past={i < step}>
            <button type="button" onclick={() => (step = i)} aria-current={i === step ? 'step' : undefined}>
              <span class="num">{i < step ? '✓' : i + 1}</span>
              {t(`wel.step.${s}`)}
            </button>
          </li>
        {/each}
      </ol>

      {#if loaded}
        {#if step === 0}
          <section class="panel">
            {#if connected && status}
              {@const def = getProvider(status.active)}
              <div class="connected">
                <ProviderTile {def} size={40} />
                <div>
                  <strong>{def.name}</strong>
                  <span class="tag">✓ {t('hub.ok')}</span>
                  <p class="muted">{status.model}</p>
                </div>
              </div>
            {:else}
              <div class="gemini">
                <div class="ghead">
                  <ProviderTile def={gemini} size={44} />
                  <div>
                    <h2>{t('wel.gemini.title')}</h2>
                    <p class="muted">{gemini.blurb[settings.uiLang]}</p>
                  </div>
                </div>
                <ol class="how">
                  <li>
                    <span>{t('wel.gemini.1')}</span>
                    <a class="btn mark" href={gemini.keyUrl} target="_blank" rel="noopener noreferrer"
                      >{t('wel.gemini.open')} ↗</a
                    >
                  </li>
                  <li><span>{t('wel.gemini.2')}</span></li>
                  <li>
                    <span>{t('wel.gemini.3')}</span>
                    <div class="keyrow">
                      <input
                        type="password"
                        autocomplete="off"
                        spellcheck="false"
                        placeholder="AIza…"
                        aria-label="Gemini API key"
                        bind:value={key}
                        onpaste={onPaste}
                        onkeydown={(e) => e.key === 'Enter' && checkGemini()}
                      />
                      <button
                        type="button"
                        class="primary"
                        disabled={!key.trim() || checking}
                        onclick={checkGemini}>{checking ? t('hub.checking') : t('hub.check')}</button
                      >
                    </div>
                    <p class="result" role="status" aria-live="polite">
                      {#if check?.ok}
                        <span class="tag">✓ {t('hub.ok')}</span>
                        {check.degraded
                          ? t('hub.degraded')
                          : t('hub.okDetail', { model: check.model, s: secs(check.latencyMs) })}
                        {#if check.busy?.length && !check.degraded}<span class="muted"
                            >{t('hub.busy', { model: check.busy[0]! })}</span
                          >{/if}
                      {:else if check && !check.ok}
                        <span class="err">{geminiError(check)}</span>
                      {/if}
                    </p>
                  </li>
                </ol>
              </div>
            {/if}

            <details bind:open={showOthers}>
              <summary>{t('wel.other')}</summary>
              {#if showOthers}
                <div class="others">
                  <ProviderHub
                    bind:settings
                    {t}
                    showMascot={false}
                    onCheck={(s) => (hubState = s)}
                    onConnected={() => refresh()}
                  />
                </div>
              {/if}
            </details>
          </section>
        {:else if step === 1}
          <section class="panel">
            <div class="lhead">
              <div>
                <h2>{t('wel.level.title')}</h2>
                <p class="muted">{t('wel.level.lead')}</p>
              </div>
            </div>
            <div class="levels" role="radiogroup" aria-label={t('opt.level')}>
              {#each LEVELS as l (l)}
                <button
                  type="button"
                  role="radio"
                  aria-checked={settings.level === l}
                  class="level"
                  class:on={settings.level === l}
                  onclick={() => set({ level: l })}
                >
                  <strong>{l}</strong>
                  <span>{t(`wel.level.${l}`)}</span>
                </button>
              {/each}
            </div>
            <h3>{t('wel.lang')}</h3>
            <div class="seg" role="radiogroup" aria-label={t('wel.lang')}>
              <button
                type="button"
                role="radio"
                aria-checked={settings.outLang === 'ru'}
                class:on={settings.outLang === 'ru'}
                onclick={() => set({ outLang: 'ru' })}>{t('opt.outLang.ru')}</button
              >
              <button
                type="button"
                role="radio"
                aria-checked={settings.outLang === 'en-simple'}
                class:on={settings.outLang === 'en-simple'}
                onclick={() => set({ outLang: 'en-simple' })}>{t('opt.outLang.en')}</button
              >
            </div>
          </section>
        {:else}
          <section class="panel">
            <h2>{t('wel.try.title')}</h2>
            {#if !connected}<p class="err">{t('wel.try.noAi')}</p>{/if}
            <DemoScene {settings} {t} ready={connected} onstate={(s) => (demoState = s)} />
            <div class="done">
              <div>
                <h3>{t('wel.done.title')}</h3>
                <p class="muted">{t('wel.done.lead')}</p>
                <a class="btn mark" href="https://www.youtube.com/" target="_blank" rel="noopener noreferrer"
                  >{t('wel.open.youtube')} ↗</a
                >
              </div>
              <dl class="keys" aria-label={t('wel.keys')}>
                <dt>{t('wel.key.click').split(':')[0]}</dt>
                <dd>{t('wel.key.click')}</dd>
                <dt><kbd>Space</kbd></dt>
                <dd>{t('wel.key.space')}</dd>
                <dt><kbd>{formatHotkey(settings.hotkeys.explain)}</kbd></dt>
                <dd>{t('wel.key.e')}</dd>
                <dt><kbd>{formatHotkey(settings.hotkeys.save)}</kbd></dt>
                <dd>{t('wel.key.s')}</dd>
                <dt><kbd>{formatHotkey(settings.hotkeys.repeat)}</kbd></dt>
                <dd>{t('wel.key.r')}</dd>
                <dt><kbd>{formatHotkey(settings.hotkeys.togglePanel)}</kbd></dt>
                <dd>{t('wel.key.panel')}</dd>
              </dl>
            </div>
          </section>
        {/if}

        <nav class="nav">
          {#if step > 0}
            <button type="button" class="ghost" onclick={() => step--}>← {t('wel.back')}</button>
          {:else}
            <span></span>
          {/if}
          {#if step < STEPS.length - 1}
            <span class="right">
              {#if step === 0 && !connected}
                <button type="button" class="ghost" onclick={() => step++}>{t('wel.later')}</button>
              {/if}
              <button
                type="button"
                class={step === 0 && !connected ? 'primary' : 'mark'}
                onclick={() => step++}>{t('wel.next')} →</button
              >
            </span>
          {/if}
        </nav>
      {/if}
    </div>
  </div>
</div>

<style>
  .page {
    max-width: 1180px;
    margin: 0 auto;
    padding: 28px 24px 80px;
  }

  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  header :global(.logo) {
    display: block;
    height: 30px;
    width: auto;
  }

  .lang {
    display: flex;
    gap: 4px;
  }

  .lang button {
    min-height: 32px;
    padding: 2px 10px;
    font-size: 13px;
  }

  .lang .on,
  .seg .on {
    border-color: var(--text);
    background: var(--text);
    color: var(--bg);
  }

  .stage {
    display: grid;
    grid-template-columns: 240px minmax(0, 1fr);
    gap: 40px;
    align-items: start;
    margin-top: 24px;
  }

  .buddy {
    position: sticky;
    top: 24px;
  }

  .buddy-circle {
    display: grid;
    place-items: center;
    width: 240px;
    height: 240px;
    border-radius: 50%;
    background: var(--accent-soft);
    color: var(--text);
    transition:
      width 0.4s var(--spring),
      height 0.4s var(--spring);
  }

  .buddy-circle.small {
    width: 200px;
    height: 200px;
  }

  .hero {
    margin: 4px 0 28px;
  }

  .brandline {
    margin: 0 0 14px;
    font-size: clamp(38px, 5.4vw, 60px);
  }

  h1 {
    margin: 0;
    font-size: clamp(22px, 2.8vw, 30px);
    line-height: 1.15;
    max-width: 26ch;
  }

  .lhead {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
  }

  @media (max-width: 720px) {
    .stage {
      grid-template-columns: 1fr;
    }

    .buddy {
      position: static;
    }

    .buddy-circle,
    .buddy-circle.small {
      width: 160px;
      height: 160px;
    }
  }

  .lead {
    margin: 16px 0 0;
    max-width: 62ch;
    font-size: 17px;
    color: var(--muted);
  }

  .progress {
    display: flex;
    gap: 8px;
    margin: 0 0 16px;
    padding: 0;
    list-style: none;
  }

  .progress button {
    box-shadow: none;
    min-height: 36px;
    padding: 4px 12px 4px 6px;
    border-color: transparent;
    background: transparent;
    color: var(--muted);
  }

  .progress .on button {
    color: var(--text);
    background: var(--surface);
    border-color: var(--line);
  }

  .num {
    display: inline-grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    border: 1.5px solid currentColor;
    font-size: 12px;
  }

  .on .num {
    background: var(--mark);
    color: var(--on-mark);
    border-color: var(--text);
  }

  .past .num {
    background: var(--text);
    color: var(--bg);
  }

  .panel {
    display: grid;
    gap: 16px;
    padding: 28px;
    border: 1.5px solid var(--line);
    border-radius: var(--r-l);
    background: var(--surface);
  }

  h2 {
    margin: 0;
    font-size: 22px;
  }

  h3 {
    margin: 8px 0 0;
    font-size: 16px;
  }

  p {
    margin: 0;
  }

  .ghead,
  .connected {
    display: flex;
    gap: 14px;
    align-items: center;
  }

  .connected strong {
    margin-right: 8px;
  }

  .how {
    display: grid;
    gap: 18px;
    margin: 20px 0 0;
    padding: 0 0 0 22px;
  }

  .how li {
    display: grid;
    gap: 10px;
    padding-left: 6px;
  }

  .how li::marker {
    font-weight: 800;
  }

  .how .btn {
    justify-self: start;
  }

  .keyrow {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .keyrow input {
    flex: 1;
    min-width: 260px;
    font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
  }

  .result {
    display: flex;
    gap: 8px;
    align-items: center;
    min-height: 24px;
    color: var(--muted);
    font-size: 14px;
  }

  .tag {
    padding: 1px 8px;
    border-radius: 6px;
    background: var(--mark);
    color: var(--on-mark);
    font-size: 13px;
    font-weight: 700;
  }

  details {
    border-top: 1.5px solid var(--line);
    padding-top: 14px;
  }

  summary {
    cursor: pointer;
    font-weight: 600;
  }

  .others {
    margin-top: 16px;
  }

  .levels {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
    gap: 10px;
  }

  .level {
    display: grid;
    justify-items: start;
    gap: 4px;
    min-height: 88px;
    padding: 14px;
    text-align: left;
    font-weight: 500;
  }

  .level strong {
    font-size: 18px;
    padding: 0 6px;
    margin-left: -6px;
    border-radius: 4px;
  }

  .level span {
    font-size: 14px;
    color: var(--muted);
  }

  .level.on {
    border-color: var(--text);
    box-shadow: inset 0 0 0 1px var(--text);
  }

  .level.on strong {
    background: var(--mark);
    color: var(--on-mark);
  }

  .seg {
    display: flex;
    gap: 6px;
  }

  .done {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 24px;
    margin-top: 8px;
  }

  .done > div {
    display: grid;
    gap: 10px;
    align-content: start;
  }

  .done .btn {
    justify-self: start;
  }

  .keys {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 8px 12px;
    margin: 0;
    font-size: 14px;
  }

  .keys dt:first-child {
    display: none;
  }

  .keys dd:first-of-type {
    grid-column: 1 / -1;
  }

  dd {
    margin: 0;
    color: var(--muted);
  }

  .nav {
    display: flex;
    justify-content: space-between;
    margin-top: 20px;
  }

  .right {
    display: flex;
    gap: 8px;
  }

  @media (max-width: 680px) {
    .done {
      grid-template-columns: 1fr;
    }
  }
</style>
