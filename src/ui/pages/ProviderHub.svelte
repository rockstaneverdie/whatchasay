<script lang="ts">
  import { onMount } from 'svelte';
  import {
    detectProvider,
    getProvider,
    keyLooksValid,
    PROVIDERS,
    type ProviderDef,
  } from '../../core/ai/catalog';
  import type { ConnectionStatus, TestResult } from '../../core/ai/connection';
  import { originPattern } from '../../core/ai/providers';
  import { sendBg } from '../../core/messaging/types';
  import { loadSecrets, saveSecrets } from '../../core/storage/secrets';
  import { loadSettings, saveSettings, type Settings } from '../../core/storage/settings';
  import type { PageKey } from '../../i18n/pages';
  import ProviderTile from './ProviderTile.svelte';

  interface Props {
    settings: Settings;
    t: (key: PageKey, params?: Record<string, string | number>) => string;
    /** The provider whose card is open. */
    selected?: string;
    /** Hide the "paste any key" box (the welcome flow has its own). */
    showPaste?: boolean;
    onConnected?: (id: string) => void;
  }

  let { settings = $bindable(), t, selected = $bindable(), showPaste = true, onConnected }: Props = $props();

  type Check = { state: 'idle' | 'checking' | 'ok' | 'error'; result?: TestResult };

  let keys = $state<Record<string, string>>({});
  let checks = $state<Record<string, Check>>({});
  let models = $state<Record<string, string[]>>({});
  let status = $state<ConnectionStatus | null>(null);
  let granted = $state<Record<string, boolean>>({});
  let showKey = $state(false);
  let paste = $state('');
  let pasteNote = $state('');
  let oauthBusy = $state(false);
  let oauthFailed = $state(false);

  const current = $derived(getProvider(selected ?? settings.provider));
  const currentCheck = $derived<Check>(checks[current.id] ?? { state: 'idle' });
  const baseUrl = (def: ProviderDef) => (def.editableBaseUrl && settings.baseUrls[def.id]) || def.baseUrl;
  const origin = $derived(current.editableBaseUrl ? originPattern(baseUrl(current)) : null);
  const ready = (id: string) => status?.providers.find((p) => p.id === id)?.ready ?? false;
  const lang = $derived(settings.uiLang);

  onMount(() => {
    selected ??= settings.provider;
    void loadSecrets().then((s) => (keys = { ...s.keys }));
    void refresh();
  });

  $effect(() => {
    const o = origin;
    if (!o || granted[o] !== undefined) return;
    void browser.permissions.contains({ origins: [o] }).then((v) => (granted[o] = v));
  });

  async function refresh() {
    status = await sendBg({ type: 'provider/status' }).catch(() => null);
  }

  /** Called from a click or paste: a permission prompt must be the first thing awaited. */
  async function check(id: string, model?: string) {
    const def = getProvider(id);
    const o = def.editableBaseUrl ? originPattern(baseUrl(def)) : null;
    if (o && !granted[o]) {
      granted[o] = await browser.permissions.request({ origins: [o] }).catch(() => false);
      if (!granted[o]) {
        checks[id] = { state: 'error', result: { ok: false, code: 'no-permission', message: '' } };
        return;
      }
    }
    checks[id] = { state: 'checking' };
    await saveSecrets({ keys: { [id]: (keys[id] ?? '').trim() } });
    settings = await saveSettings({ baseUrls: { ...$state.snapshot(settings.baseUrls) } });
    const res = await sendBg({
      type: 'provider/test',
      id,
      activate: true,
      ...(model ? { model } : {}),
    }).catch((e: unknown): TestResult => ({ ok: false, code: 'unknown', message: String(e) }));
    checks[id] = { state: res.ok ? 'ok' : 'error', result: res };
    if (res.models?.length) models[id] = res.models.map((m) => m.id);
    settings = await loadSettings();
    await refresh();
    if (res.ok) onConnected?.(id);
  }

  function onPaste(id: string) {
    // Let the input update first; pasting is the user saying "this is my key, go".
    setTimeout(() => {
      if ((keys[id] ?? '').trim()) void check(id);
    }, 0);
  }

  function onAnyKey() {
    const key = paste.trim();
    if (!key) {
      pasteNote = '';
      return;
    }
    const def = detectProvider(key);
    if (!def) {
      pasteNote = t('hub.paste.unknown');
      return;
    }
    pasteNote = t('hub.paste.detected', { name: def.name });
    selected = def.id;
    keys[def.id] = key;
    paste = '';
    void check(def.id);
  }

  async function oauth() {
    oauthBusy = true;
    oauthFailed = false;
    const res = await sendBg({ type: 'provider/oauth', id: 'openrouter' }).catch(() => null);
    oauthBusy = false;
    if (!res?.ok) {
      oauthFailed = true;
      return;
    }
    keys = { ...(await loadSecrets()).keys };
    await check('openrouter');
  }

  async function removeKey(id: string) {
    keys[id] = '';
    await saveSecrets({ keys: { [id]: '' } });
    checks[id] = { state: 'idle' };
    await refresh();
  }

  function setBaseUrl(id: string, value: string) {
    settings.baseUrls[id] = value.trim();
    void saveSettings({ baseUrls: { [id]: value.trim() } });
  }

  async function activate(id: string) {
    settings = await saveSettings({ provider: id });
    await refresh();
  }

  async function pickModel(id: string, model: string) {
    settings = await saveSettings({ models: { [id]: model } });
    void check(id, model);
  }

  function errorText(def: ProviderDef, r: Extract<TestResult, { ok: false }>): string {
    if (def.badge === 'local') {
      if (r.code === 'network') return t('conn.err.local', { name: def.name });
      if (r.code === 'bad-key' && def.id === 'ollama') return t('conn.err.local403');
    }
    const known: Record<string, PageKey> = {
      'no-key': 'conn.err.no-key',
      'bad-key': 'conn.err.bad-key',
      'rate-limit': 'conn.err.rate-limit',
      'no-credits': 'conn.err.no-credits',
      'bad-model': 'conn.err.bad-model',
      network: 'conn.err.network',
      'no-permission': 'conn.err.no-permission',
      timeout: 'conn.err.timeout',
      blocked: 'conn.err.blocked',
    };
    const k = known[r.code];
    return k ? t(k) : t('conn.err.other', { msg: r.message || r.code });
  }

  const seconds = (ms: number) =>
    (ms / 1000).toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US', { maximumFractionDigits: 1 });
  const modelList = $derived.by(() => {
    const list = models[current.id] ?? [];
    const chosen = settings.models[current.id];
    return chosen && !list.includes(chosen) ? [chosen, ...list] : list;
  });
</script>

<div class="hub">
  {#if showPaste}
    <label class="paste">
      <span class="label">{t('hub.paste')}</span>
      <input
        type="password"
        autocomplete="off"
        spellcheck="false"
        placeholder={t('hub.paste.placeholder')}
        bind:value={paste}
        oninput={onAnyKey}
      />
      {#if pasteNote}<span class="note" role="status">{pasteNote}</span>{/if}
    </label>
  {/if}

  <div class="grid" role="tablist" aria-label={t('hub.others')}>
    {#each PROVIDERS as def (def.id)}
      <button
        type="button"
        role="tab"
        class="pick"
        class:on={current.id === def.id}
        aria-selected={current.id === def.id}
        onclick={() => (selected = def.id)}
      >
        <ProviderTile {def} size={30} />
        <span class="name">{def.name}</span>
        <span class="meta">
          {#if status?.active === def.id && ready(def.id)}
            <span class="tag mark">{t('hub.active')}</span>
          {:else if ready(def.id) && def.needsKey}
            <span class="tag">{t('hub.ready')}</span>
          {:else}
            <span class="badge">{t(`hub.badge.${def.badge}` as PageKey)}</span>
          {/if}
        </span>
      </button>
    {/each}
  </div>

  <div class="card" role="tabpanel" aria-label={current.name}>
    <header>
      <ProviderTile def={current} size={44} />
      <div class="title">
        <h3>{current.name}</h3>
        <p class="muted">{current.blurb[lang]}</p>
      </div>
      {#if status?.active === current.id && ready(current.id)}
        <span class="tag mark">{t('hub.active')}</span>
      {:else if ready(current.id) && currentCheck.state !== 'checking'}
        <button type="button" onclick={() => activate(current.id)}>{t('hub.makeActive')}</button>
      {/if}
    </header>

    <ol class="steps">
      {#if current.oauth}
        <li>
          <p class="muted">{t('hub.oauth.lead')}</p>
          <button type="button" class="mark" onclick={oauth} disabled={oauthBusy}>{t('hub.oauth')}</button>
          {#if oauthFailed}<p class="err" role="status">{t('hub.oauth.fail')}</p>{/if}
          <p class="or muted">{t('hub.oauth.or')}</p>
        </li>
      {/if}

      {#if current.signupUrl}
        <li>
          <span class="step">{t('hub.step.account')}</span>
          <span class="row">
            <span class="muted">{t('hub.noAccount', { name: current.name })}</span>
            <a class="btn ghost" href={current.signupUrl} target="_blank" rel="noopener noreferrer"
              >{t('hub.signup')} ↗</a
            >
          </span>
        </li>
      {/if}

      {#if current.installUrl}
        <li>
          <span class="step">{t('hub.step.account')}</span>
          <span class="row">
            <span class="muted">{t('hub.local.lead')}</span>
            <a class="btn ghost" href={current.installUrl} target="_blank" rel="noopener noreferrer"
              >{t('hub.install', { name: current.name })} ↗</a
            >
          </span>
        </li>
      {/if}

      {#if current.editableBaseUrl}
        <li>
          <label class="field">
            <span class="step">{t('hub.baseUrl')}</span>
            <input
              spellcheck="false"
              placeholder="http://localhost:8080/v1"
              value={baseUrl(current)}
              onchange={(e) => setBaseUrl(current.id, (e.currentTarget as HTMLInputElement).value)}
            />
          </label>
          {#if origin && granted[origin] === false}
            <p class="muted">{t('hub.grant', { origin })}</p>
          {/if}
        </li>
      {/if}

      {#if current.needsKey || current.id === 'custom'}
        <li>
          <span class="step">{t('hub.step.key')}</span>
          <div class="keyrow">
            {#if current.keyUrl}
              <a class="btn" href={current.keyUrl} target="_blank" rel="noopener noreferrer"
                >{t('hub.getKey')} ↗</a
              >
            {/if}
            <input
              class="key"
              type={showKey ? 'text' : 'password'}
              autocomplete="off"
              spellcheck="false"
              aria-label="{t('hub.step.key')} {current.name}"
              placeholder={current.keyPlaceholder ?? ''}
              bind:value={keys[current.id]}
              onpaste={() => onPaste(current.id)}
            />
            <button type="button" class="ghost" onclick={() => (showKey = !showKey)}
              >{showKey ? t('opt.key.hide') : t('opt.key.show')}</button
            >
          </div>
          {#if keys[current.id] && current.keyPattern && !keyLooksValid(current, keys[current.id] ?? '')}
            <p class="muted">
              {t('hub.key.format', { name: current.name, placeholder: current.keyPlaceholder ?? '' })}
            </p>
          {/if}
          {#if current.hint}<p class="muted">{current.hint[lang]}</p>{/if}
        </li>
      {:else if current.hint}
        <li><p class="muted">{current.hint[lang]}</p></li>
      {/if}

      <li>
        <span class="step">{t('hub.step.check')}</span>
        <div class="row">
          <button
            type="button"
            class="primary"
            disabled={currentCheck.state === 'checking' ||
              (current.needsKey && !(keys[current.id] ?? '').trim())}
            onclick={() => check(current.id)}
            >{currentCheck.state === 'checking' ? t('hub.checking') : t('hub.check')}</button
          >
          <span class="result" role="status" aria-live="polite">
            {#if currentCheck.state === 'ok' && currentCheck.result?.ok}
              <span class="tag mark">✓ {t('hub.ok')}</span>
              <span class="muted"
                >{t('hub.okDetail', {
                  model: currentCheck.result.model,
                  s: seconds(currentCheck.result.latencyMs),
                })}</span
              >
            {:else if currentCheck.state === 'error' && currentCheck.result && !currentCheck.result.ok}
              <span class="err">{errorText(current, currentCheck.result)}</span>
            {/if}
          </span>
        </div>
      </li>

      {#if modelList.length}
        <li>
          <label class="field">
            <span class="step">{t('hub.model')}</span>
            <select
              value={settings.models[current.id] ?? ''}
              onchange={(e) => pickModel(current.id, (e.currentTarget as HTMLSelectElement).value)}
            >
              {#each modelList as m (m)}<option value={m}>{m}</option>{/each}
            </select>
            <span class="muted">{t('hub.model.hint')}</span>
          </label>
        </li>
      {/if}
    </ol>

    {#if current.needsKey && ready(current.id)}
      <button type="button" class="ghost remove" onclick={() => removeKey(current.id)}
        >{t('hub.remove')}</button
      >
    {/if}
  </div>
</div>

<style>
  .hub {
    display: grid;
    gap: 16px;
  }

  .paste {
    display: grid;
    gap: 6px;
  }

  .label,
  .step {
    font-weight: 700;
    font-size: 14px;
  }

  .note {
    font-size: 13px;
    color: var(--muted);
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(168px, 1fr));
    gap: 8px;
  }

  .pick {
    display: grid;
    grid-template-columns: auto 1fr;
    grid-template-rows: auto auto;
    column-gap: 10px;
    justify-content: start;
    align-items: center;
    padding: 10px 12px;
    text-align: left;
    font-weight: 600;
    background: var(--surface);
  }

  .pick :global(.tile) {
    grid-row: span 2;
  }

  .pick .name {
    font-size: 14px;
    line-height: 1.2;
  }

  .pick .meta {
    line-height: 1.2;
  }

  .pick.on {
    border-color: var(--text);
    box-shadow: inset 0 0 0 1px var(--text);
  }

  .badge {
    font-size: 12px;
    font-weight: 500;
    color: var(--muted);
  }

  .tag {
    display: inline-block;
    padding: 1px 8px;
    border: 1.5px solid var(--line);
    border-radius: 6px;
    font-size: 12px;
    font-weight: 700;
    white-space: nowrap;
  }

  .tag.mark {
    border-color: transparent;
    background: var(--mark);
    color: var(--on-mark);
  }

  .card {
    padding: 20px;
    border: 1.5px solid var(--line);
    border-radius: var(--r-l);
    background: var(--surface);
  }

  header {
    display: flex;
    gap: 14px;
    align-items: center;
  }

  .title {
    flex: 1;
    min-width: 0;
  }

  h3 {
    margin: 0;
    font-size: 18px;
  }

  header p {
    margin: 2px 0 0;
  }

  .steps {
    display: grid;
    gap: 16px;
    margin: 20px 0 0;
    padding: 0;
    list-style: none;
  }

  .steps li {
    display: grid;
    gap: 8px;
  }

  .steps p {
    margin: 0;
  }

  .or {
    text-align: center;
  }

  .row,
  .keyrow {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }

  .row .muted {
    flex: 1;
    min-width: 200px;
  }

  .key {
    flex: 1;
    min-width: 220px;
    font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
    font-size: 14px;
  }

  .field {
    display: grid;
    gap: 6px;
  }

  .result {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    min-height: 24px;
  }

  .remove {
    margin-top: 14px;
    color: var(--muted);
    font-weight: 500;
  }
</style>
