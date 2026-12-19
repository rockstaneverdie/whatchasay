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
  import type { Mood } from '../../ui/brand/mascot-shapes';
  import { levelMood } from '../../ui/brand/moods';
  import DemoScene from '../../ui/pages/DemoScene.svelte';
  import ProviderHub from '../../ui/pages/ProviderHub.svelte';
  import ProviderTile from '../../ui/pages/ProviderTile.svelte';
  import Speech from '../../ui/pages/Speech.svelte';
  import { applyPageTheme } from '../../ui/pages/theme';

  const STEPS = ['ai', 'level', 'subs', 'try'] as const;
  const LEVELS = ['A2', 'B1', 'B2', 'C1'] as const;
  const gemini = getProvider('gemini');
  const OS_SIGNUP = 'https://www.opensubtitles.com/en/users/sign_up';
  const OS_CONSUMERS = 'https://www.opensubtitles.com/en/consumers';

  let settings = $state<Settings>(structuredClone(DEFAULT_SETTINGS));
  let loaded = $state(false);
  let step = $state(0);
  let status = $state<ConnectionStatus | null>(null);
  let key = $state('');
  let keyFocused = $state(false);
  let checking = $state(false);
  let check = $state<TestResult | null>(null);
  let showOthers = $state(false);
  let hubState = $state<'idle' | 'checking' | 'ok' | 'error'>('idle');
  let demoState = $state<'idle' | 'loading' | 'done' | 'saved' | 'error'>('idle');
  let osKey = $state('');
  let osFocused = $state(false);
  let osState = $state<'idle' | 'checking' | 'ok' | 'bad'>('idle');

  const t = (k: PageKey, params?: Record<string, string | number>) => pageT(settings.uiLang, k, params);
  // A saved model means a check passed; a stored key alone proves nothing.
  const connected = $derived(!!status?.configured && !!status?.model);

  /** The mascot's line and face: the page's whole guidance, in its voice. */
  const speech = $derived.by((): { mood: Mood | 'hello'; text: string } => {
    if (step === 0) {
      if (keyFocused && !checking) return { mood: 'away', text: t('w.say.peek') };
      if (checking || hubState === 'checking') return { mood: 'think', text: t('w.say.checking') };
      if (check?.ok || hubState === 'ok')
        return check?.ok && check.degraded
          ? { mood: 'happy', text: t('w.say.degraded') }
          : { mood: 'happy', text: t('w.say.ok') };
      if ((check && !check.ok) || hubState === 'error') return { mood: 'oops', text: t('w.say.error') };
      return connected ? { mood: 'happy', text: t('w.say.ok') } : { mood: 'hello', text: t('w.say.hello') };
    }
    if (step === 1) return { mood: levelMood(settings.level), text: t('w.say.level') };
    if (step === 2) {
      if (osFocused && osState !== 'checking') return { mood: 'away', text: t('w.say.peek') };
      if (osState === 'checking') return { mood: 'think', text: t('w.say.checking') };
      if (osState === 'ok') return { mood: 'happy', text: t('w.say.subsOk') };
      if (osState === 'bad') return { mood: 'oops', text: t('w.subs.bad') };
      return { mood: 'curious', text: t('w.say.subs') };
    }
    if (!connected) return { mood: 'oops', text: t('w.say.tryNoAi') };
    if (demoState === 'loading') return { mood: 'think', text: t('w.say.thinking') };
    if (demoState === 'done') return { mood: 'aha', text: t('w.say.done') };
    if (demoState === 'saved') return { mood: 'happy', text: t('w.say.saved') };
    if (demoState === 'error') return { mood: 'oops', text: t('w.say.error') };
    return { mood: 'curious', text: t('w.say.try') };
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
    document.title = `WhatchaSay? — ${t(`w.step.${STEPS[step]}` as PageKey)}`;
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
      network: 'conn.err.network',
      timeout: 'conn.err.timeout',
      'bad-model': 'conn.err.bad-model',
      server: 'conn.err.server',
      'no-key': 'conn.err.no-key',
    };
    return map[r.code] ? t(map[r.code]!) : t('conn.err.other', { msg: r.message || r.code });
  }

  const example = $derived(t(`ex.${settings.outLang === 'ru' ? 'ru' : 'en'}.${settings.level}` as PageKey));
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

  <div class="stage">
    <aside class="buddy">
      <Speech mood={speech.mood} text={speech.text} size={170} />
    </aside>

    <main class="content">
      <ol class="steps" aria-label="steps">
        {#each STEPS as s, i (s)}
          <li>
            <button
              type="button"
              class:on={i === step}
              class:past={i < step}
              aria-current={i === step ? 'step' : undefined}
              onclick={() => (step = i)}
            >
              <span class="num">{i < step ? '✓' : i + 1}</span>{t(`w.step.${s}` as PageKey)}
            </button>
          </li>
        {/each}
      </ol>

      {#if loaded}
        {#if step === 0}
          <section class="sheet">
            <h1><span class="marker">{t('w.ai.title')}</span></h1>
            {#if connected && status && !check}
              {@const def = getProvider(status.active)}
              <p class="done-row">
                <ProviderTile {def} size={40} />
                <strong>{def.name}</strong>
                <span class="tag">✓ {t('w.ai.connected')}</span>
              </p>
            {:else}
              <ol class="todo">
                <li>
                  <span>{t('w.ai.1')}</span>
                  <a class="btn mark" href={gemini.keyUrl} target="_blank" rel="noopener noreferrer"
                    >{t('w.ai.1.btn')} ↗</a
                  >
                </li>
                <li><span>{t('w.ai.2')}</span></li>
                <li>
                  <span>{t('w.ai.3')}</span>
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
                    <button
                      type="button"
                      class="primary"
                      disabled={!key.trim() || checking}
                      onclick={checkGemini}>{checking ? t('hub.checking') : t('hub.check')}</button
                    >
                  </div>
                  <p class="result" role="status" aria-live="polite">
                    {#if check?.ok}
                      <span class="tag">✓ {t('w.ai.connected')}</span>
                      <span class="muted">{check.degraded ? t('hub.degraded') : check.model}</span>
                    {:else if check && !check.ok}
                      <span class="err">{geminiError(check)}</span>
                    {/if}
                  </p>
                </li>
              </ol>
            {/if}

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
        {:else if step === 1}
          <section class="sheet">
            <h1><span class="marker">{t('w.level.title')}</span></h1>
            <div class="levels" role="radiogroup" aria-label={t('w.level.title')}>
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
                  <span>{t(`lvl.${l}` as PageKey)}</span>
                </button>
              {/each}
            </div>
            <div class="lang-row">
              <span>{t('w.level.lang')}</span>
              <div class="seg" role="radiogroup" aria-label={t('w.level.lang')}>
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
            </div>
            <figure class="example">
              <figcaption>{t('w.level.example', { level: settings.level })}</figcaption>
              {#key example}<p>{example}</p>{/key}
            </figure>
          </section>
        {:else if step === 2}
          <section class="sheet">
            <h1><span class="marker">{t('w.subs.title')}</span> <small>{t('w.subs.optional')}</small></h1>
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
                  <button
                    type="button"
                    class="primary"
                    disabled={!osKey.trim() || osState === 'checking'}
                    onclick={checkOs}>{t('w.subs.check')}</button
                  >
                </div>
                <p class="result" role="status" aria-live="polite">
                  {#if osState === 'ok'}<span class="tag">✓ {t('w.subs.ok')}</span>{/if}
                  {#if osState === 'bad'}<span class="err">{t('w.subs.bad')}</span>{/if}
                </p>
              </li>
            </ol>
          </section>
        {:else}
          <section class="sheet">
            <h1><span class="marker">{t('w.try.title')}</span></h1>
            <DemoScene {settings} {t} ready={connected} onstate={(s) => (demoState = s)} />
            <div class="finish">
              <div>
                <h2>{t('w.done.title')}</h2>
                <p class="muted">{t('w.done.text')}</p>
                <a class="btn mark" href="https://www.youtube.com/" target="_blank" rel="noopener noreferrer"
                  >{t('w.done.youtube')} ↗</a
                >
              </div>
              <dl class="keys" aria-label={t('w.keys')}>
                <dt><kbd>Space</kbd></dt>
                <dd>{t('w.key.space')}</dd>
                <dt><kbd>{formatHotkey(settings.hotkeys.save)}</kbd></dt>
                <dd>{t('w.key.s')}</dd>
                <dt><kbd>{formatHotkey(settings.hotkeys.explain)}</kbd></dt>
                <dd>{t('w.key.e')}</dd>
              </dl>
            </div>
          </section>
        {/if}

        <nav class="nav">
          {#if step > 0}
            <button type="button" class="ghost" onclick={() => step--}>← {t('w.back')}</button>
          {:else}
            <span></span>
          {/if}
          {#if step < STEPS.length - 1}
            <span class="right">
              {#if (step === 0 && !connected) || (step === 2 && osState !== 'ok')}
                <button type="button" class="ghost" onclick={() => step++}
                  >{step === 2 ? t('w.subs.skip') : t('w.later')}</button
                >
              {/if}
              <button type="button" class="mark" onclick={() => step++}>{t('w.next')} →</button>
            </span>
          {/if}
        </nav>
      {/if}
    </main>
  </div>
</div>

<style>
  .page {
    max-width: 1120px;
    margin: 0 auto;
    padding: 24px 28px 80px;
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
    box-shadow: none;
  }

  .lang .on,
  .seg .on {
    border-color: var(--text);
    background: var(--text);
    color: var(--bg);
  }

  .stage {
    display: grid;
    grid-template-columns: 280px minmax(0, 1fr);
    gap: 48px;
    align-items: start;
    margin-top: 28px;
  }

  .buddy {
    position: sticky;
    top: 28px;
    padding-top: 8px;
  }

  .steps {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 0 0 18px;
    padding: 0;
    list-style: none;
  }

  .steps button {
    min-height: 36px;
    padding: 4px 12px 4px 5px;
    border: 0;
    background: transparent;
    box-shadow: none;
    color: var(--muted);
    font-weight: 750;
  }

  .steps button.on {
    color: var(--text);
  }

  .num {
    display: inline-grid;
    place-items: center;
    width: 26px;
    height: 26px;
    margin-right: 6px;
    border: 2px solid currentColor;
    border-radius: 50%;
    font-size: 12px;
  }

  .on .num {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--on-accent);
  }

  .past .num {
    border-color: var(--text);
    background: var(--text);
    color: var(--bg);
  }

  /* A sheet of paper with a hard offset shadow: the comic panel the mascot talks about. */
  .sheet {
    display: grid;
    gap: 18px;
    padding: 28px 30px;
    border: 2.5px solid var(--text);
    border-radius: 24px;
    background: var(--surface);
    box-shadow: 6px 6px 0 var(--text);
  }

  h1 {
    margin: 0;
    font-size: clamp(26px, 3.2vw, 36px);
    line-height: 1.1;
  }

  h1 small {
    font-size: 15px;
    font-weight: 700;
    color: var(--muted);
  }

  h2 {
    margin: 0;
    font-size: 20px;
  }

  /* A raspberry marker stroke under the step's key words. */
  .marker {
    background: linear-gradient(
      transparent 62%,
      var(--accent-soft) 62%,
      var(--accent-soft) 92%,
      transparent 92%
    );
    box-decoration-break: clone;
    -webkit-box-decoration-break: clone;
  }

  p {
    margin: 0;
  }

  .todo {
    display: grid;
    gap: 18px;
    margin: 0;
    padding: 0;
    list-style: none;
    counter-reset: todo;
  }

  .todo li {
    position: relative;
    display: grid;
    gap: 10px;
    padding-left: 46px;
    counter-increment: todo;
    font-size: 16px;
    font-weight: 650;
  }

  .todo li::before {
    content: counter(todo);
    position: absolute;
    left: 0;
    top: -3px;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border: 2.5px solid var(--text);
    border-radius: 50%;
    font-weight: 900;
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
    min-width: 240px;
    font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
  }

  .result {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    min-height: 24px;
    font-size: 14px;
  }

  .tag {
    padding: 2px 10px;
    border-radius: 999px;
    background: var(--accent);
    color: var(--on-accent);
    font-size: 13px;
    font-weight: 800;
  }

  .done-row {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  details {
    border-top: 2px dashed var(--line);
    padding-top: 14px;
  }

  summary {
    cursor: pointer;
    font-weight: 750;
    color: var(--muted);
  }

  .others {
    margin-top: 16px;
  }

  .levels {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 10px;
  }

  .level {
    display: grid;
    justify-items: start;
    justify-content: start;
    align-content: start;
    gap: 4px;
    min-height: 84px;
    padding: 14px;
    text-align: left;
    font-weight: 600;
  }

  .level strong {
    font-size: 20px;
  }

  .level span {
    font-size: 14px;
    color: var(--muted);
  }

  .level.on {
    border-color: var(--text);
    background: var(--accent);
    color: var(--on-accent);
    box-shadow: 0 3px 0 var(--text);
  }

  .level.on span {
    color: var(--on-accent);
  }

  .lang-row {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    font-weight: 750;
  }

  .seg {
    display: flex;
    gap: 6px;
  }

  .example {
    margin: 0;
    padding: 16px 18px;
    border-radius: 18px;
    background: var(--sunken);
  }

  .example figcaption {
    margin-bottom: 6px;
    font-size: 13px;
    font-weight: 750;
    color: var(--muted);
  }

  .example p {
    font-size: 16px;
    font-weight: 650;
    animation: fade 0.3s ease;
  }

  @keyframes fade {
    from {
      opacity: 0;
      transform: translateY(4px);
    }
  }

  .finish {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 24px;
    align-items: start;
  }

  .finish > div {
    display: grid;
    gap: 10px;
  }

  .finish .btn {
    justify-self: start;
  }

  .keys {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 8px 12px;
    margin: 0;
    font-size: 14px;
  }

  dd {
    margin: 0;
    color: var(--muted);
  }

  .nav {
    display: flex;
    justify-content: space-between;
    margin-top: 22px;
  }

  .right {
    display: flex;
    gap: 8px;
  }

  @media (max-width: 860px) {
    .stage {
      grid-template-columns: 1fr;
      gap: 20px;
    }

    .buddy {
      position: static;
    }

    .finish {
      grid-template-columns: 1fr;
    }
  }
</style>
