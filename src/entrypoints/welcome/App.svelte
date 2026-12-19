<script lang="ts">
  import { onMount } from 'svelte';
  import { fly } from 'svelte/transition';
  import { getProvider, PROVIDERS } from '../../core/ai/catalog';
  import type { ConnectionStatus } from '../../core/ai/connection';
  import { formatHotkey } from '../../core/player/hotkeys';
  import { sendBg } from '../../core/messaging/types';
  import { loadSecrets, saveSecrets } from '../../core/storage/secrets';
  import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings } from '../../core/storage/settings';
  import { pageT, type PageKey } from '../../i18n/pages';
  import Logo from '../../ui/brand/Logo.svelte';
  import Mascot from '../../ui/brand/Mascot.svelte';
  import type { Mood } from '../../ui/brand/mascot-shapes';
  import DemoScene from '../../ui/pages/DemoScene.svelte';
  import KeyGuide from '../../ui/pages/KeyGuide.svelte';
  import ProviderHub from '../../ui/pages/ProviderHub.svelte';
  import ProviderTile from '../../ui/pages/ProviderTile.svelte';
  import { applyPageTheme } from '../../ui/pages/theme';

  /**
   * First run in three short steps: choose an AI (Gemini is recommended because it is free), get
   * and paste its key with a short animated how-to, try a phrase. OpenSubtitles waits, folded, at
   * the end for those who want it.
   */
  const STEPS = ['pick', 'connect', 'try'] as const;
  const OS_SIGNUP = 'https://www.opensubtitles.com/en/users/sign_up';
  const OS_CONSUMERS = 'https://www.opensubtitles.com/en/consumers';
  const featured = PROVIDERS.find((p) => p.recommended) ?? PROVIDERS[0]!;
  const others = PROVIDERS.filter((p) => p.id !== featured.id);

  let settings = $state<Settings>(structuredClone(DEFAULT_SETTINGS));
  let loaded = $state(false);
  let step = $state(0);
  /** Moving back plays the step change the other way. */
  let dir = $state(1);
  let chosen = $state(featured.id);
  let status = $state<ConnectionStatus | null>(null);
  let keyFocused = $state(false);
  let hubState = $state<'idle' | 'checking' | 'ok' | 'error'>('idle');
  let demoState = $state<'idle' | 'loading' | 'done' | 'saved' | 'error'>('idle');
  let osKey = $state('');
  let osFocused = $state(false);
  let osState = $state<'idle' | 'checking' | 'ok' | 'bad'>('idle');

  const t = (k: PageKey, params?: Record<string, string | number>) => pageT(settings.uiLang, k, params);
  const def = $derived(getProvider(chosen));
  // A saved model means a check passed; a stored key alone proves nothing.
  const connected = $derived(!!status?.configured && !!status?.model);
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** The mascot shows how things go without a word: it looks away while a key is typed. */
  const mood = $derived.by((): Mood | 'hello' => {
    if (hubState === 'checking' || osState === 'checking' || demoState === 'loading') return 'think';
    if (keyFocused || osFocused) return 'away';
    if (demoState === 'done') return 'aha';
    if (demoState === 'saved' || hubState === 'ok') return 'happy';
    if (hubState === 'error' || osState === 'bad' || demoState === 'error') return 'oops';
    if (step === 0) return 'hello';
    return connected ? 'happy' : 'curious';
  });

  const heading = $derived(
    step === 0
      ? { title: t('w.pick.title'), lead: t('w.pick.lead') }
      : step === 1
        ? {
            title: t('w.connect.title', { name: def.name }),
            lead: def.needsKey ? t('w.connect.lead') : t('w.connect.leadLocal'),
          }
        : { title: t('w.try.title'), lead: t('w.try.lead') },
  );

  onMount(async () => {
    settings = await loadSettings();
    applyPageTheme(settings.theme, settings.uiLang);
    await refresh();
    if (connected && status) {
      chosen = status.active;
      step = 2;
    }
    const s = await loadSecrets();
    if (s.osApiKey) {
      osKey = s.osApiKey;
      osState = 'ok';
    }
    loaded = true;
  });

  $effect(() => {
    document.title = `WhatchaSay? — ${heading.title}`;
  });

  async function refresh() {
    status = await sendBg({ type: 'provider/status' }).catch(() => null);
  }

  function goto(i: number) {
    dir = i < step ? -1 : 1;
    step = i;
    hubState = 'idle';
    keyFocused = false;
    scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  }

  function choose(id: string) {
    chosen = id;
    goto(1);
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

  function badge(id: string): string {
    return t(`hub.badge.${getProvider(id).badge}` as PageKey);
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
    <ol class="stepper" aria-label={t('w.steps')}>
      {#each STEPS as s, i (s)}
        <li class:on={i === step} class:past={i < step}>
          <button
            type="button"
            disabled={i > step && !(i === 2 && connected)}
            aria-current={i === step ? 'step' : undefined}
            onclick={() => goto(i)}
          >
            <span class="dot">{i < step ? '✓' : i + 1}</span>{t(`w.step.${s}` as PageKey)}
          </button>
        </li>
      {/each}
    </ol>

    <main>
      <div class="intro">
        <div class="face"><Mascot {mood} size={84} follow react sparks label="WhatchaSay?" /></div>
        <div>
          <h1>{heading.title}</h1>
          <p class="muted">{heading.lead}</p>
        </div>
      </div>

      {#key step}
        <div class="stage" in:fly={{ x: reduced ? 0 : 28 * dir, duration: reduced ? 0 : 260 }}>
          {#if step === 0}
            <button
              type="button"
              class="featured"
              class:on={chosen === featured.id}
              onclick={() => choose(featured.id)}
            >
              <ProviderTile def={featured} size={52} />
              <span class="text">
                <span class="name">{featured.name} <span class="reco">{t('w.pick.reco')}</span></span>
                <span class="muted">{featured.blurb[settings.uiLang]}</span>
              </span>
              <span class="go" aria-hidden="true">→</span>
            </button>

            <p class="others-title">{t('w.pick.others')}</p>
            <div class="grid">
              {#each others as p (p.id)}
                <button type="button" class="choice" class:on={chosen === p.id} onclick={() => choose(p.id)}>
                  <ProviderTile def={p} size={30} />
                  <span class="name">{p.name}</span>
                  <span class="muted small">{badge(p.id)}</span>
                </button>
              {/each}
            </div>
          {:else if step === 1}
            {#if def.needsKey && def.keyUrl}
              <section class="card">
                <KeyGuide {def} {t} />
              </section>
            {/if}
            <ProviderHub
              bind:settings
              {t}
              selected={chosen}
              single
              showPaste={false}
              showMascot={false}
              onCheck={(s) => (hubState = s)}
              onKeyFocus={(f) => (keyFocused = f)}
              onConnected={() => refresh()}
            />
            <nav class="nav">
              <button type="button" class="ghost" onclick={() => goto(0)}>← {t('w.back')}</button>
              <span class="right">
                {#if !connected}
                  <button type="button" class="ghost" onclick={() => goto(2)}>{t('w.skip')}</button>
                {/if}
                <button type="button" class:mark={connected} disabled={!connected} onclick={() => goto(2)}
                  >{t('w.next')} →</button
                >
              </span>
            </nav>
          {:else}
            {#if connected && status}
              {@const active = getProvider(status.active)}
              <p class="done-row">
                <ProviderTile def={active} size={26} />
                <span>{active.name}</span>
                <span class="ok">✓ {t('w.ai.connected')}</span>
                <button type="button" class="link" onclick={() => goto(0)}>{t('w.change')}</button>
              </p>
            {/if}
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
        </div>
      {/key}
    </main>
  {/if}
</div>

<style>
  .page {
    max-width: 820px;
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
  }

  .lang .on {
    border-color: var(--text);
    background: var(--text);
    color: var(--bg);
  }

  /* Three quiet steps joined by a line; the current one is filled. */
  .stepper {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 32px 0 0;
    padding: 0;
    list-style: none;
  }

  .stepper li {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .stepper li + li::before {
    content: '';
    width: 28px;
    height: 1.5px;
    background: var(--line);
  }

  .stepper li.past + li::before,
  .stepper li.on::before {
    background: var(--text);
  }

  .stepper button {
    min-height: 34px;
    padding: 2px 6px 2px 2px;
    border: 0;
    background: transparent;
    color: var(--muted);
    font-weight: 700;
  }

  .stepper button:disabled {
    opacity: 1;
  }

  .stepper .on button {
    color: var(--text);
  }

  .dot {
    display: inline-grid;
    place-items: center;
    width: 26px;
    height: 26px;
    margin-right: 8px;
    border: 1.5px solid currentColor;
    border-radius: 50%;
    font-size: 12px;
    transition:
      background 0.2s,
      color 0.2s;
  }

  .on .dot,
  .past .dot {
    border-color: var(--text);
    background: var(--text);
    color: var(--bg);
  }

  main {
    display: grid;
    gap: 22px;
    margin-top: 28px;
  }

  .intro {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 18px;
    align-items: center;
  }

  .face {
    display: grid;
    place-items: center;
    width: 96px;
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

  .stage {
    display: grid;
    gap: 18px;
  }

  /* Step 1: the recommended AI as one large choice, the others as a calm grid. */
  .featured {
    display: grid;
    grid-template-columns: auto 1fr auto;
    gap: 16px;
    align-items: center;
    min-height: 0;
    padding: 18px 20px;
    border: 1.5px solid var(--line);
    border-radius: 18px;
    background: var(--surface);
    text-align: left;
    font-weight: 600;
  }

  .featured.on {
    border-color: var(--text);
  }

  .featured .text {
    display: grid;
    gap: 4px;
  }

  .featured .name {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    font-size: 18px;
    font-weight: 800;
  }

  .reco {
    padding: 2px 10px;
    border-radius: 99px;
    background: var(--accent-soft);
    color: var(--accent-text);
    font-size: 12.5px;
    font-weight: 750;
  }

  .go {
    font-size: 20px;
    color: var(--muted);
  }

  .others-title {
    margin-top: 4px;
    font-size: 14px;
    font-weight: 700;
    color: var(--muted);
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 8px;
  }

  .choice {
    display: grid;
    grid-template-columns: auto 1fr auto;
    gap: 10px;
    align-items: center;
    min-height: 52px;
    padding: 8px 12px;
    border: 1.5px solid var(--line);
    border-radius: 14px;
    background: var(--surface);
    text-align: left;
    font-weight: 650;
  }

  .choice.on {
    border-color: var(--text);
  }

  .small {
    font-size: 12.5px;
  }

  .card {
    display: grid;
    gap: 16px;
    padding: 20px 22px;
    border: 1px solid var(--line);
    border-radius: 18px;
    background: var(--surface);
  }

  .nav {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .right {
    display: flex;
    gap: 8px;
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
    color: var(--muted);
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  details.extra {
    display: grid;
    gap: 12px;
    border-top: 1px solid var(--line);
    padding-top: 12px;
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

    .stepper li + li::before {
      width: 10px;
    }
  }
</style>
