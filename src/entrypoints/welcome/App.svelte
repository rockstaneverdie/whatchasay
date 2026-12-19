<script lang="ts">
  import { onMount } from 'svelte';
  import { getProvider } from '../../core/ai/catalog';
  import type { ConnectionStatus, TestResult } from '../../core/ai/connection';
  import { formatHotkey } from '../../core/player/hotkeys';
  import { sendBg } from '../../core/messaging/types';
  import { loadSecrets, saveSecrets } from '../../core/storage/secrets';
  import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings } from '../../core/storage/settings';
  import { pageT, type PageKey } from '../../i18n/pages';
  import Logo from '../../ui/brand/Logo.svelte';
  import Mascot from '../../ui/brand/Mascot.svelte';
  import type { Mood } from '../../ui/brand/mascot-shapes';
  import DemoScene from '../../ui/pages/DemoScene.svelte';
  import ProviderHub from '../../ui/pages/ProviderHub.svelte';
  import ProviderTile from '../../ui/pages/ProviderTile.svelte';
  import { applyPageTheme } from '../../ui/pages/theme';

  /**
   * First run, on one page: get a free key, paste it, try a phrase. Everything else (another AI,
   * OpenSubtitles) is folded away for those who want it.
   */
  const gemini = getProvider('gemini');
  const OS_SIGNUP = 'https://www.opensubtitles.com/en/users/sign_up';
  const OS_CONSUMERS = 'https://www.opensubtitles.com/en/consumers';

  let settings = $state<Settings>(structuredClone(DEFAULT_SETTINGS));
  let loaded = $state(false);
  let status = $state<ConnectionStatus | null>(null);
  let key = $state('');
  let keyFocused = $state(false);
  let checking = $state(false);
  let check = $state<TestResult | null>(null);
  let showOthers = $state(false);
  let changing = $state(false);
  let hubState = $state<'idle' | 'checking' | 'ok' | 'error'>('idle');
  let demoState = $state<'idle' | 'loading' | 'done' | 'saved' | 'error'>('idle');
  let osKey = $state('');
  let osFocused = $state(false);
  let osState = $state<'idle' | 'checking' | 'ok' | 'bad'>('idle');

  const t = (k: PageKey, params?: Record<string, string | number>) => pageT(settings.uiLang, k, params);
  // A saved model means a check passed; a stored key alone proves nothing.
  const connected = $derived(!!status?.configured && !!status?.model);

  /** The mascot shows how things go without a word: it looks away while a key is typed. */
  const mood = $derived.by((): Mood | 'hello' => {
    if (keyFocused || osFocused) return 'away';
    if (checking || hubState === 'checking' || osState === 'checking' || demoState === 'loading')
      return 'think';
    if (demoState === 'done') return 'aha';
    if (demoState === 'saved') return 'happy';
    if ((check && !check.ok) || hubState === 'error' || osState === 'bad' || demoState === 'error')
      return 'oops';
    if (check?.ok || hubState === 'ok') return 'happy';
    return connected ? 'curious' : 'hello';
  });

  onMount(async () => {
    settings = await loadSettings();
    applyPageTheme(settings.theme, settings.uiLang);
    await refresh();
    const s = await loadSecrets();
    if (s.osApiKey) {
      osKey = s.osApiKey;
      osState = 'ok';
    }
    loaded = true;
  });

  $effect(() => {
    document.title = `WhatchaSay? — ${connected ? t('w.try.title') : t('w.ai.title')}`;
  });

  async function refresh() {
    status = await sendBg({ type: 'provider/status' }).catch(() => null);
  }

  async function checkGemini() {
    const k = key.trim();
    if (!k) return;
    keyFocused = false;
    checking = true;
    check = null;
    await saveSecrets({ keys: { gemini: k } });
    check = await sendBg({ type: 'provider/test', id: 'gemini', activate: true }).catch(
      (e: unknown): TestResult => ({ ok: false, code: 'unknown', message: String(e) }),
    );
    checking = false;
    settings = await loadSettings();
    await refresh();
    if (check.ok) changing = false;
  }

  async function checkOs() {
    const k = osKey.trim();
    if (!k) return;
    osFocused = false;
    osState = 'checking';
    await saveSecrets({ osApiKey: k });
    const r = await sendBg({ type: 'os/search', params: { query: 'test', languages: 'en' } }).catch(
      () => null,
    );
    osState = r?.ok ? 'ok' : 'bad';
  }

  async function set(patch: Parameters<typeof saveSettings>[0]) {
    settings = await saveSettings(patch);
    applyPageTheme(settings.theme, settings.uiLang);
  }

  function geminiError(r: Extract<TestResult, { ok: false }>): string {
    const map: Record<string, PageKey> = {
      'bad-key': 'conn.err.bad-key',
      'rate-limit': 'conn.err.rate-limit',
      'day-limit': 'conn.err.day-limit',
      network: 'conn.err.network',
      timeout: 'conn.err.timeout',
      'bad-model': 'conn.err.bad-model',
      server: 'conn.err.server',
      'no-key': 'conn.err.no-key',
    };
    return map[r.code] ? t(map[r.code]!) : t('conn.err.other', { msg: r.message || r.code });
  }
</script>

<div class="page">
  <header>
    <Logo class="logo" label="WhatchaSay?" />
    <div class="lang" role="group" aria-label="Language">
      <button type="button" class:on={settings.uiLang === 'ru'} onclick={() => set({ uiLang: 'ru' })}
        >RU</button
      >
      <button type="button" class:on={settings.uiLang === 'en'} onclick={() => set({ uiLang: 'en' })}
        >EN</button
      >
    </div>
  </header>

  {#if loaded}
    <main>
      <div class="intro">
        <div class="face"><Mascot {mood} size={92} follow react sparks label="WhatchaSay?" /></div>
        <div>
          <h1>{connected ? t('w.try.title') : t('w.ai.title')}</h1>
          <p class="muted">{connected ? t('w.try.lead') : t('w.ai.lead')}</p>
        </div>
      </div>

      {#if connected && status && !changing}
        {@const def = getProvider(status.active)}
        <p class="done-row">
          <ProviderTile {def} size={28} />
          <span>{def.name}</span>
          <span class="ok">✓ {t('w.ai.connected')}</span>
          <button type="button" class="link" onclick={() => (changing = true)}>{t('w.ai.change')}</button>
        </p>
      {:else}
        <section class="card">
          <ol class="todo">
            <li>
              <span>{t('w.ai.1')}</span>
              <a class="btn mark" href={gemini.keyUrl} target="_blank" rel="noopener noreferrer"
                >{t('w.ai.1.btn')} ↗</a
              >
            </li>
            <li>
              <span>{t('w.ai.2')}</span>
              <div class="keyrow">
                <input
                  type="password"
                  autocomplete="off"
                  spellcheck="false"
                  placeholder="AIza… / AQ.…"
                  aria-label="Gemini API key"
                  bind:value={key}
                  onfocus={() => (keyFocused = true)}
                  onblur={() => (keyFocused = false)}
                  onpaste={() => setTimeout(() => void checkGemini(), 0)}
                  onkeydown={(e) => e.key === 'Enter' && checkGemini()}
                />
                <button type="button" disabled={!key.trim() || checking} onclick={checkGemini}
                  >{checking ? t('hub.checking') : t('hub.check')}</button
                >
              </div>
              <p class="result" role="status" aria-live="polite">
                {#if check?.ok}
                  <span class="ok">✓ {t('w.ai.connected')}</span>
                  {#if check.degraded}<span class="muted">{t('hub.degraded')}</span>{/if}
                {:else if check && !check.ok}
                  <span class="err">{geminiError(check)}</span>
                {/if}
              </p>
            </li>
          </ol>

          <details bind:open={showOthers}>
            <summary>{t('w.ai.other')}</summary>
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
      {/if}

      {#if connected}
        <section class="card">
          <DemoScene {settings} {t} ready={connected} onstate={(s) => (demoState = s)} />
        </section>

        <div class="next">
          <p>{t('w.done.text')}</p>
          <a class="btn mark" href="https://www.youtube.com/" target="_blank" rel="noopener noreferrer"
            >{t('w.done.youtube')} ↗</a
          >
        </div>
        <p class="keys muted" aria-label={t('w.keys')}>
          <kbd>Space</kbd>
          {t('w.key.space')} · <kbd>{formatHotkey(settings.hotkeys.save)}</kbd>
          {t('w.key.s')} · <kbd>{formatHotkey(settings.hotkeys.explain)}</kbd>
          {t('w.key.e')}
        </p>

        <!-- For those who want it: subtitles for films that come without them. -->
        <details class="extra">
          <summary>{t('w.subs.title')}</summary>
          <p class="muted">{t('w.subs.lead')}</p>
          <ol class="todo">
            <li>
              <span>{t('w.subs.1')}</span>
              <a class="btn" href={OS_SIGNUP} target="_blank" rel="noopener noreferrer"
                >{t('w.subs.1.btn')} ↗</a
              >
            </li>
            <li>
              <span>{t('w.subs.2')}</span>
              <a class="btn" href={OS_CONSUMERS} target="_blank" rel="noopener noreferrer"
                >{t('w.subs.2.btn')} ↗</a
              >
            </li>
            <li>
              <span>{t('w.subs.3')}</span>
              <div class="keyrow">
                <input
                  type="password"
                  autocomplete="off"
                  spellcheck="false"
                  aria-label="OpenSubtitles API key"
                  bind:value={osKey}
                  onfocus={() => (osFocused = true)}
                  onblur={() => (osFocused = false)}
                  onpaste={() => setTimeout(() => void checkOs(), 0)}
                  onkeydown={(e) => e.key === 'Enter' && checkOs()}
                />
                <button type="button" disabled={!osKey.trim() || osState === 'checking'} onclick={checkOs}
                  >{t('w.subs.check')}</button
                >
              </div>
              <p class="result" role="status" aria-live="polite">
                {#if osState === 'ok'}<span class="ok">✓ {t('w.subs.ok')}</span>{/if}
                {#if osState === 'bad'}<span class="err">{t('w.subs.bad')}</span>{/if}
              </p>
            </li>
          </ol>
        </details>
      {/if}
    </main>
  {/if}
</div>

<style>
  .page {
    max-width: 760px;
    margin: 0 auto;
    padding: 24px 24px 80px;
  }

  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  header :global(.logo) {
    display: block;
    height: 26px;
    width: auto;
  }

  .lang {
    display: flex;
    gap: 4px;
  }

  .lang button {
    min-height: 30px;
    padding: 2px 10px;
    font-size: 13px;
    box-shadow: none;
  }

  .lang .on {
    border-color: var(--text);
    background: var(--text);
    color: var(--bg);
  }

  main {
    display: grid;
    gap: 20px;
    margin-top: 40px;
  }

  .intro {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 20px;
    align-items: center;
  }

  .face {
    display: grid;
    place-items: center;
    width: 104px;
    color: var(--text);
  }

  h1 {
    margin: 0 0 6px;
    font-size: clamp(24px, 3vw, 30px);
    line-height: 1.15;
  }

  p {
    margin: 0;
  }

  .card {
    display: grid;
    gap: 16px;
    padding: 22px 24px;
    border: 1px solid var(--line);
    border-radius: 18px;
    background: var(--surface);
  }

  .todo {
    display: grid;
    gap: 16px;
    margin: 0;
    padding: 0;
    list-style: none;
    counter-reset: todo;
  }

  .todo li {
    position: relative;
    display: grid;
    gap: 10px;
    padding-left: 38px;
    counter-increment: todo;
    font-size: 16px;
    font-weight: 600;
  }

  .todo li::before {
    content: counter(todo);
    position: absolute;
    left: 0;
    top: -1px;
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: var(--sunken);
    font-size: 13px;
    font-weight: 800;
  }

  .todo .btn {
    justify-self: start;
  }

  .keyrow {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .keyrow input {
    flex: 1;
    min-width: 220px;
    font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
  }

  .result {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    min-height: 22px;
    font-size: 14px;
  }

  .ok {
    font-weight: 750;
    color: var(--accent-text);
  }

  .done-row {
    display: flex;
    align-items: center;
    gap: 10px;
    font-weight: 650;
  }

  .link {
    min-height: 0;
    padding: 0;
    border: 0;
    background: none;
    box-shadow: none;
    color: var(--muted);
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  details {
    border-top: 1px solid var(--line);
    padding-top: 12px;
  }

  details.extra {
    display: grid;
    gap: 12px;
  }

  details.extra[open] {
    padding-bottom: 4px;
  }

  details.extra > p,
  details.extra > ol {
    margin-top: 12px;
  }

  summary {
    cursor: pointer;
    font-weight: 650;
    color: var(--muted);
  }

  .others {
    margin-top: 14px;
  }

  .next {
    display: flex;
    flex-wrap: wrap;
    gap: 12px 16px;
    align-items: center;
    justify-content: space-between;
  }

  .keys {
    font-size: 13px;
  }

  @media (max-width: 560px) {
    .intro {
      grid-template-columns: 1fr;
      justify-items: start;
    }
  }
</style>
