<script lang="ts">
  import { onMount } from 'svelte';
  import { getProvider } from '../../core/ai/catalog';
  import type { ConnectionStatus } from '../../core/ai/connection';
  import { sendBg, type BgResponses, type TabRequest, type TabStatus } from '../../core/messaging/types';
  import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings } from '../../core/storage/settings';
  import { pageT, type PageKey } from '../../i18n/pages';
  import Speech from '../../ui/pages/Speech.svelte';
  import { popupMood } from '../../ui/brand/moods';
  import { WORDMARK } from '../../ui/brand/wordmark';
  import ProviderTile from '../../ui/pages/ProviderTile.svelte';
  import { applyPageTheme } from '../../ui/pages/theme';

  let settings = $state<Settings>(structuredClone(DEFAULT_SETTINGS));
  let tabId = $state<number | null>(null);
  let status = $state<TabStatus | null>(null);
  let loaded = $state(false);
  let siteAccess = $state(true);
  /** Only web pages can host the overlay; the access hint makes no sense elsewhere. */
  let tabIsWeb = $state(false);
  let provider = $state<ConnectionStatus | null>(null);
  let stats = $state<BgResponses['review/stats'] | null>(null);

  const t = (key: PageKey, params?: Record<string, string | number>) => pageT(settings.uiLang, key, params);
  const def = $derived(provider ? getProvider(provider.active) : null);
  /** The mascot speaks up only when something needs doing; otherwise it stays out of the way. */
  const line = $derived.by(() => {
    if (!loaded) return '';
    if (provider && !provider.configured) return t('popup.say.noAi');
    if (status?.closedPlayer) return t('popup.closedPlayer');
    if (!status?.hasVideo) return stats && stats.due > 0 ? t('popup.say.due', { n: stats.due }) : '';
    if (!status.trackLabel) return t('popup.say.noSubs');
    return '';
  });
  // The mascot says how things stand before any text is read.
  const mood = $derived(
    popupMood({
      loaded,
      configured: provider?.configured ?? true,
      hasVideo: !!status?.hasVideo,
      hasTrack: !!status?.trackLabel,
      due: stats?.due ?? 0,
    }),
  );

  async function toTab<T>(msg: TabRequest): Promise<T | null> {
    if (tabId === null) return null;
    try {
      return ((await browser.tabs.sendMessage(tabId, msg)) as T | undefined) ?? null;
    } catch {
      return null; // No content script in this tab, or no frame with a video answered.
    }
  }

  onMount(async () => {
    settings = await loadSettings();
    applyPageTheme(settings.theme, settings.uiLang);
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    tabId = tab?.id ?? null;
    tabIsWeb = /^https?:/.test(tab?.url ?? '');
    siteAccess = await browser.permissions.contains({ origins: ['<all_urls>'] }).catch(() => true);
    [status, provider, stats] = await Promise.all([
      toTab<TabStatus>({ type: 'ui/status' }),
      sendBg({ type: 'provider/status' }).catch(() => null),
      sendBg({ type: 'review/stats' }).catch(() => null),
    ]);
    loaded = true;
  });

  async function grant() {
    siteAccess = await browser.permissions.request({ origins: ['<all_urls>'] });
  }

  async function togglePanel() {
    status = (await toTab<TabStatus>({ type: 'ui/toggle-panel' })) ?? status;
  }

  async function font(delta: number) {
    const next = Math.round((settings.panel.fontScale + delta) * 100) / 100;
    settings = await saveSettings({ panel: { fontScale: next } });
  }

  // Firefox closes a popup when a file picker opens, so the picker lives in a small window.
  async function openUpload() {
    if (tabId === null) return;
    await browser.windows.create({
      url: `${browser.runtime.getURL('/upload.html')}?tab=${tabId}`,
      type: 'popup',
      width: 440,
      height: 260,
    });
    window.close();
  }

  async function openPage(hash: string) {
    await browser.tabs.create({ url: browser.runtime.getURL(`/options.html#${hash}`) });
    window.close();
  }

  function onPagesClick(e: MouseEvent, hash: string) {
    e.preventDefault();
    void openPage(hash);
  }
</script>

<main>
  <header>
    <span class="brand">
      <svg class="word" viewBox="0 0 {WORDMARK.width} {WORDMARK.height}" aria-hidden="true"
        ><path d={WORDMARK.d} fill="currentColor" /></svg
      >
    </span>
    <a
      class="icon"
      href="/options.html#ai"
      title={t('popup.settings')}
      aria-label={t('popup.settings')}
      onclick={(e) => onPagesClick(e, 'ai')}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"
        ><path
          d="M4 7h10M18 7h2M4 17h4M12 17h8"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
        /><circle cx="16" cy="7" r="2.2" fill="none" stroke="currentColor" stroke-width="2" /><circle
          cx="10"
          cy="17"
          r="2.2"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        /></svg
      >
    </a>
  </header>

  {#if line}<Speech {mood} text={line} size={58} layout="row" compact />{/if}

  {#if !loaded}
    <div class="card skeleton" aria-busy="true"></div>
  {:else}
    {#if !siteAccess && !status && tabIsWeb}
      <section class="card">
        <p>{t('popup.noAccess')}</p>
        <button type="button" class="primary" onclick={grant}>{t('popup.grant')}</button>
      </section>
    {/if}

    {#if provider && !provider.configured}
      <button type="button" class="mark" onclick={() => openPage('ai')}>{t('popup.connect')}</button>
    {/if}

    {#if !line && !status?.hasVideo}
      <p class="hint">{t('popup.hint.noVideo')}</p>
    {/if}

    {#if status?.hasVideo}
      <section class="card">
        {#if status.trackLabel}
          <div class="status">
            <span class="label">{t('popup.subs')}</span>
            <span class="value">{status.trackLabel}</span>
          </div>
        {/if}
        {#if !status.trackLabel}
          <button type="button" class={provider?.configured ? 'mark' : ''} onclick={openUpload}
            >{t('popup.load')}</button
          >
        {/if}
        <button
          type="button"
          class="switch"
          role="switch"
          aria-checked={status.panelVisible}
          onclick={togglePanel}
        >
          <span>{t('popup.panel')}</span>
          <span class="track" aria-hidden="true"><span class="knob"></span></span>
        </button>
        <div class="fontrow">
          <span>{t('popup.font')}</span>
          <span class="stepper">
            <button
              type="button"
              aria-label="A−"
              disabled={settings.panel.fontScale <= 0.7}
              onclick={() => font(-0.1)}>A−</button
            >
            <span class="scale">{Math.round(settings.panel.fontScale * 100)}%</span>
            <button
              type="button"
              aria-label="A+"
              disabled={settings.panel.fontScale >= 1.6}
              onclick={() => font(0.1)}>A+</button
            >
          </span>
        </div>
        {#if status.trackLabel}
          <button type="button" class="ghost small" onclick={openUpload}>{t('popup.load')}</button>
        {/if}
      </section>
    {/if}

    {#if stats && stats.total > 0}
      <section class="card row">
        <div class="status">
          <span class="value">{t('popup.phrasesCount', { n: stats.total })}</span>
          {#if stats.due > 0}<span class="muted">{t('popup.reviewDue', { n: stats.due })}</span>{/if}
        </div>
        <button type="button" class={stats.due > 0 ? 'mark' : ''} onclick={() => openPage('review')}
          >{t('popup.review')}</button
        >
      </section>
    {/if}

    {#if provider?.configured && def}
      <footer>
        <ProviderTile {def} size={22} />
        <span class="ai">{def.name}{provider.model ? ` · ${provider.model}` : ''}</span>
        <a href="/options.html#ai" onclick={(e) => onPagesClick(e, 'ai')}>{t('popup.change')}</a>
      </footer>
    {/if}
  {/if}
</main>

<style>
  main {
    width: 320px;
    padding: 14px;
    display: grid;
    gap: 10px;
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 0 4px;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-left: -4px;
  }

  .word {
    height: 20px;
    width: auto;
  }

  .icon {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: var(--r-s);
    color: var(--text);
  }

  .icon:hover {
    background: var(--sunken);
  }

  p {
    margin: 0;
  }

  .card {
    display: grid;
    gap: 10px;
    padding: 14px;
    border: 1.5px solid var(--line);
    border-radius: var(--r-m);
    background: var(--surface);
  }

  .card.row {
    grid-template-columns: 1fr auto;
    align-items: center;
  }

  .skeleton {
    height: 96px;
    background: var(--sunken);
    border-color: transparent;
  }

  .status {
    display: grid;
    gap: 2px;
  }

  .label {
    font-size: 12px;
    font-weight: 700;
    color: var(--muted);
  }

  .value {
    font-size: 14px;
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .switch,
  .fontrow {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 32px;
    padding: 0;
    border: 0;
    background: transparent;
    font-weight: 500;
    font-size: 14px;
  }

  .switch .track {
    position: relative;
    box-sizing: border-box;
    width: 38px;
    height: 22px;
    border: 2px solid var(--text);
    border-radius: 999px;
    transition: background 0.15s;
  }

  .switch .knob {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--text);
    transition: transform 0.15s;
  }

  .switch[aria-checked='true'] .track {
    background: var(--mark);
  }

  .switch[aria-checked='true'] .knob {
    background: var(--on-mark);
    transform: translateX(16px);
  }

  .stepper {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .stepper button {
    min-height: 30px;
    padding: 2px 10px;
    font-size: 13px;
  }

  .scale {
    min-width: 42px;
    text-align: center;
    font-variant-numeric: tabular-nums;
    font-size: 13px;
  }

  .small {
    min-height: 32px;
    justify-self: start;
    padding: 4px 8px;
    font-size: 13px;
    font-weight: 500;
    color: var(--muted);
  }

  footer {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 2px 0;
    font-size: 12px;
    color: var(--muted);
  }

  .ai {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .hint {
    margin: 4px 2px 0;
    font-size: 14px;
    color: var(--muted);
  }
</style>
