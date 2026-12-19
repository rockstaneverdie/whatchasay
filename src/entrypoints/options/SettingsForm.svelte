<script lang="ts">
  import {
    DEFAULT_HOTKEYS,
    formatHotkey,
    hotkeyFromEvent,
    type HotkeyAction,
  } from '../../core/player/hotkeys';
  import { saveSettings, type Settings, type SettingsPatch } from '../../core/storage/settings';
  import type { PageKey } from '../../i18n/pages';
  import SubtitlePreview from '../../ui/pages/SubtitlePreview.svelte';
  import { applyPageTheme } from '../../ui/pages/theme';

  interface Props {
    settings: Settings;
    section: 'learning' | 'look' | 'keys';
    t: (key: PageKey, params?: Record<string, string | number>) => string;
  }

  let { settings = $bindable(), section, t }: Props = $props();

  const LEVELS = ['A2', 'B1', 'B2', 'C1'] as const;
  const HOTKEY_ACTIONS = Object.keys(DEFAULT_HOTKEYS) as HotkeyAction[];

  let savedFlash = $state(false);
  let saveTimer: ReturnType<typeof setTimeout> | undefined;

  function persist(patch: SettingsPatch) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      void saveSettings(patch).then((s) => {
        settings = s;
        applyPageTheme(s.theme, s.uiLang);
        savedFlash = true;
        setTimeout(() => (savedFlash = false), 1200);
      });
    }, 250);
  }

  /** Writes the whole current form; simple and always consistent. */
  function save() {
    persist($state.snapshot(settings) as SettingsPatch);
  }

  function captureHotkey(action: HotkeyAction, e: KeyboardEvent) {
    if (e.key === 'Tab') return;
    e.preventDefault();
    const spec = hotkeyFromEvent(e);
    if (!spec) return;
    settings.hotkeys[action] = spec;
    save();
  }

  function resetHotkeys() {
    settings.hotkeys = { ...DEFAULT_HOTKEYS };
    save();
  }
</script>

<div class="form">
  <p class="saved" aria-live="polite">{savedFlash ? t('opt.saved') : ''}</p>

  {#if section === 'learning'}
    <section>
      <h2>{t('opt.level')}</h2>
      <div class="levels" role="radiogroup" aria-label={t('opt.level')}>
        {#each LEVELS as l (l)}
          <label class="level" class:on={settings.level === l}>
            <input type="radio" bind:group={settings.level} value={l} onchange={save} />
            <strong>{l}</strong>
            <span>{t(`lvl.${l}`)}</span>
          </label>
        {/each}
      </div>
      <label class="field">
        <span>{t('opt.outLang')}</span>
        <select bind:value={settings.outLang} onchange={save}>
          <option value="ru">{t('opt.outLang.ru')}</option>
          <option value="en-simple">{t('opt.outLang.en')}</option>
        </select>
      </label>
      <figure class="example">
        <figcaption>{t('w.level.example', { level: settings.level })}</figcaption>
        <p>{t(`ex.${settings.outLang === 'ru' ? 'ru' : 'en'}.${settings.level}`)}</p>
      </figure>
      <label class="check">
        <input type="checkbox" bind:checked={settings.onlyPast} onchange={save} />
        {t('opt.onlyPast')}
      </label>
      <details>
        <summary>{t('opt.advanced')}</summary>
        <div class="grid">
          <label class="field">
            <span>{t('opt.budget')}</span>
            <input
              type="number"
              min="2000"
              step="1000"
              bind:value={settings.contextBudgetTokens}
              onchange={save}
            />
          </label>
          <label class="field">
            <span>{t('opt.window')}</span>
            <input type="number" min="10" step="10" bind:value={settings.contextWindowCues} onchange={save} />
          </label>
        </div>
      </details>
    </section>
  {:else if section === 'look'}
    <section>
      <h2>{t('look.subs')}</h2>
      <div class="look">
        <div class="controls">
          <div class="choice" role="radiogroup" aria-label={t('look.subs')}>
            {#each ['bottom', 'side'] as const as l (l)}
              <label class="opt" class:on={settings.panel.layout === l}>
                <input type="radio" bind:group={settings.panel.layout} value={l} onchange={save} />
                <strong>{t(`look.layout.${l}`)}</strong>
                <span>{t(`look.layout.${l}.hint`)}</span>
              </label>
            {/each}
          </div>

          {#if settings.panel.layout === 'bottom'}
            <div class="grid">
              <label class="field">
                <span>{t('look.position')}</span>
                <select bind:value={settings.panel.position} onchange={save}>
                  <option value="bottom">{t('look.position.bottom')}</option>
                  <option value="top">{t('look.position.top')}</option>
                </select>
              </label>
              <label class="field">
                <span>{t('look.offset')}: {settings.panel.offsetPct}%</span>
                <input type="range" min="4" max="40" bind:value={settings.panel.offsetPct} oninput={save} />
              </label>
            </div>
          {:else}
            <div class="grid">
              <label class="field">
                <span>{t('opt.panel.side')}</span>
                <select bind:value={settings.panel.side} onchange={save}>
                  <option value="right">{t('opt.panel.side.right')}</option>
                  <option value="left">{t('opt.panel.side.left')}</option>
                </select>
              </label>
              <label class="field">
                <span>{t('opt.panel.width')}: {settings.panel.widthPct}</span>
                <input type="range" min="28" max="40" bind:value={settings.panel.widthPct} oninput={save} />
              </label>
            </div>
          {/if}

          <div class="grid">
            <label class="field">
              <span>{t('look.size')}: {Math.round(settings.panel.fontScale * 100)}%</span>
              <input
                type="range"
                min="0.7"
                max="1.6"
                step="0.05"
                bind:value={settings.panel.fontScale}
                oninput={save}
              />
            </label>
            <label class="field">
              <span>{t('opt.panel.textBg')}</span>
              <select bind:value={settings.panel.textBg} onchange={save}>
                <option value="glass">{t('opt.panel.textBg.glass')}</option>
                <option value="shadow">{t('opt.panel.textBg.shadow')}</option>
                <option value="solid">{t('opt.panel.textBg.solid')}</option>
              </select>
            </label>
          </div>
          <label class="check">
            <input type="checkbox" bind:checked={settings.panel.hideSiteCaptions} onchange={save} />
            {t('look.hideSite')}
          </label>
        </div>
        <figure class="preview">
          <SubtitlePreview panel={settings.panel} />
          <figcaption class="muted">{t('look.preview')}</figcaption>
        </figure>
      </div>
    </section>

    <section>
      <h2>{t('opt.tab.look')}</h2>
      <div class="grid">
        <label class="field">
          <span>{t('opt.theme')}</span>
          <select bind:value={settings.theme} onchange={save}>
            <option value="auto">{t('opt.theme.auto')}</option>
            <option value="dark">{t('opt.theme.dark')}</option>
            <option value="light">{t('opt.theme.light')}</option>
          </select>
        </label>
        <label class="field">
          <span>{t('opt.uiLang')}</span>
          <select bind:value={settings.uiLang} onchange={save}>
            <option value="ru">Русский</option>
            <option value="en">English</option>
          </select>
        </label>
      </div>
    </section>
  {:else}
    <section>
      <h2>{t('opt.hotkeys')}</h2>
      <p class="muted">{t('opt.hotkeys.hint')}</p>
      <div class="hotkeys">
        {#each HOTKEY_ACTIONS as a (a)}
          <label class="field row">
            <span>{t(`opt.hk.${a}`)}</span>
            <input
              readonly
              value={formatHotkey(settings.hotkeys[a])}
              onkeydown={(e) => captureHotkey(a, e)}
            />
          </label>
        {/each}
      </div>
      <button type="button" onclick={resetHotkeys}>{t('opt.hotkeys.reset')}</button>
    </section>
  {/if}
</div>

<style>
  .example {
    margin: 0;
    padding: 14px 16px;
    border-radius: 16px;
    background: var(--sunken);
  }

  .example figcaption {
    margin-bottom: 4px;
    font-size: 13px;
    font-weight: 750;
    color: var(--muted);
  }

  .example p {
    margin: 0;
    font-weight: 650;
  }

  .form {
    position: relative;
  }

  .saved {
    position: fixed;
    top: 16px;
    right: 20px;
    margin: 0;
    padding: 2px 10px;
    border-radius: 6px;
    background: var(--mark);
    color: var(--on-mark);
    font-weight: 700;
  }

  .saved:empty {
    display: none;
  }

  section + section {
    margin-top: 16px;
  }

  .look {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(260px, 380px);
    gap: 24px;
    align-items: start;
  }

  .preview {
    position: sticky;
    top: 16px;
    margin: 0;
    display: grid;
    gap: 8px;
  }

  .choice {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }

  .opt {
    display: grid;
    gap: 2px;
    padding: 12px 14px;
    border: 2px solid var(--line);
    border-radius: var(--r-m);
    cursor: pointer;
  }

  .opt.on {
    border-color: var(--text);
  }

  .opt span {
    font-size: 13px;
    color: var(--muted);
  }

  .opt input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .opt:has(input:focus-visible) {
    outline: 3px solid var(--accent);
    outline-offset: 2px;
  }

  @media (max-width: 860px) {
    .look {
      grid-template-columns: 1fr;
    }
  }

  section {
    padding: 24px;
    border: 1.5px solid var(--line);
    border-radius: var(--r-l);
    background: var(--surface);
  }

  h2 {
    margin: 0 0 16px;
    font-size: 20px;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 14px 0;
  }

  .field.row {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    margin: 8px 0;
  }

  .field > span:first-child {
    font-weight: 600;
    font-size: 14px;
  }

  .check {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 12px 0;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 0 20px;
  }

  .levels {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 8px;
  }

  .level {
    display: grid;
    gap: 2px;
    padding: 12px 14px;
    border: 1.5px solid var(--line);
    border-radius: var(--r-m);
    cursor: pointer;
  }

  .level:hover {
    border-color: var(--muted);
  }

  .level.on {
    border-color: var(--text);
    box-shadow: inset 0 0 0 1px var(--text);
  }

  .level.on strong {
    background: var(--mark);
    color: var(--on-mark);
    justify-self: start;
    padding: 0 6px;
    border-radius: 4px;
  }

  .level span {
    font-size: 13px;
    color: var(--muted);
  }

  .level input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .level:has(input:focus-visible) {
    outline: 2px solid var(--text);
    outline-offset: 2px;
  }

  details {
    margin-top: 12px;
  }

  summary {
    cursor: pointer;
    font-weight: 600;
    color: var(--muted);
  }

  .hotkeys input {
    width: 140px;
    text-align: center;
    cursor: pointer;
  }
</style>
