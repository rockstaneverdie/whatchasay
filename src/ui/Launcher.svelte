<script lang="ts">
  import { SUBTITLE_ENCODINGS, type SubtitleEncoding } from '../core/subtitles/decode';
  import { formatMediaInfo } from '../core/subtitles/media-info';
  import { trackTitle } from '../core/player/page-tracks';
  import type { OverlayActions } from './actions';
  import type { OverlayState } from './state.svelte';
  import Mascot from './brand/Mascot.svelte';
  import { cardMood } from './brand/moods';

  interface Props {
    ui: OverlayState;
    actions: OverlayActions;
    onPickFile: () => void;
  }

  let { ui, actions, onPickFile }: Props = $props();

  /** The list of other subtitle sources is folded away while subtitles are on. */
  let showSources = $state(false);
  /** Everything beyond the subtitles themselves. */
  let showMore = $state(false);

  const watching = $derived(formatMediaInfo(ui.mediaInfo));
  const shift = $derived(ui.offsetMs / 1000);
  const shiftLabel = $derived(
    shift === 0
      ? ui.t('menu.sync.none')
      : ui.t('menu.sync.value', { s: `${shift > 0 ? '+' : ''}${shift.toFixed(1)}` }),
  );
  const sourcesOpen = $derived(!ui.track || showSources);

  function toggleMenu() {
    ui.menuOpen = !ui.menuOpen;
    showSources = false;
    showMore = false;
    if (ui.menuOpen) actions.refreshSniffed();
  }

  function run(fn: () => void) {
    return () => {
      ui.menuOpen = false;
      fn();
    };
  }

  function onEncoding(e: Event) {
    actions.setEncoding((e.currentTarget as HTMLSelectElement).value as SubtitleEncoding | 'auto');
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && ui.menuOpen) {
      e.preventDefault();
      ui.menuOpen = false;
    }
  }
</script>

<div
  class="launcher interactive"
  class:left={ui.settings.panel.layout === 'side' && ui.settings.panel.side === 'left'}
>
  <button
    type="button"
    class="fab glass"
    aria-haspopup="menu"
    aria-expanded={ui.menuOpen}
    title={ui.t('launcher.title')}
    onclick={toggleMenu}
    ><Mascot
      mood={ui.syncing
        ? 'think'
        : ui.card
          ? cardMood(ui.card.status, !!ui.card.saved)
          : ui.menuOpen
            ? 'curious'
            : 'idle'}
      size={30}
      react
      sparks
    /></button
  >

  {#if ui.menuOpen}
    <div class="menu glass" role="menu" tabindex="-1" onkeydown={onKeydown}>
      <div class="block">
        {#if ui.track}
          <div class="row">
            <span class="grow">
              <span class="caption">{ui.t('menu.subs')}</span>
              <span class="label">{ui.track.label}</span>
            </span>
            <button
              type="button"
              class="switch"
              role="switch"
              aria-checked={ui.panelVisible}
              aria-label={ui.t('menu.subs.show')}
              onclick={actions.togglePanel}><span class="knob"></span></button
            >
          </div>
          <button
            type="button"
            class="link"
            aria-expanded={showSources}
            onclick={() => (showSources = !showSources)}
            >{ui.t('menu.subs.change')} {showSources ? '▴' : '▾'}</button
          >
        {:else}
          <span class="caption">{ui.t('menu.subs')}</span>
          <p class="hint">{ui.t('menu.subs.none')}</p>
        {/if}

        {#if sourcesOpen}
          <div class="sources">
            {#each ui.pageTracks as tr (tr.index)}
              <button type="button" role="menuitem" onclick={run(() => actions.importPageTrack(tr.index))}>
                <span class="ico" aria-hidden="true">▶</span>{ui.t('menu.subs.pageTrack', {
                  label: trackTitle(tr),
                })}
              </button>
            {/each}
            {#if ui.sniffActive}
              {#each ui.sniffed as g (g.key)}
                <button type="button" role="menuitem" onclick={run(() => actions.importSniffed(g.key))}>
                  <span class="ico" aria-hidden="true">▶</span>{ui.t('menu.subs.pageTrack', {
                    label: `${g.label}${g.lang ? ` · ${g.lang}` : ''}`,
                  })}
                </button>
              {/each}
            {/if}
            <button type="button" role="menuitem" onclick={run(actions.openSearch)}>
              <span class="ico" aria-hidden="true">⌕</span>{ui.t('menu.subs.search')}
            </button>
            <button type="button" role="menuitem" onclick={run(onPickFile)}>
              <span class="ico" aria-hidden="true">＋</span>{ui.t('menu.subs.file')}
            </button>
            {#if ui.hasFile}
              <label class="row small">
                <span>{ui.t('menu.encoding')}</span>
                <select value={ui.encoding} onchange={onEncoding}>
                  <option value="auto">{ui.t('menu.encoding.auto')}</option>
                  {#each SUBTITLE_ENCODINGS as enc (enc)}
                    <option value={enc}>{enc}</option>
                  {/each}
                </select>
              </label>
            {/if}
          </div>
        {/if}
      </div>

      <!-- The rest only when asked for: what is playing, timing, layout, which video. -->
      <button type="button" class="link more" aria-expanded={showMore} onclick={() => (showMore = !showMore)}
        >{ui.t('menu.more')} {showMore ? '▴' : '▾'}</button
      >
      {#if showMore}
        <div class="block watching">
          <span class="caption">{ui.t('menu.watching')}</span>
          <button type="button" class="title" role="menuitem" onclick={run(() => (ui.mediaFormOpen = true))}>
            <span class="name">{watching || ui.t('menu.watching.unknown')}</span>
            <span class="edit">{ui.t('menu.watching.edit')}</span>
          </button>
        </div>

        {#if ui.track}
          <!-- Subtitles out of step with speech: the most common fix, in plain words. -->
          <div class="block">
            <span class="caption">{ui.t('menu.sync')}</span>
            <div class="sync">
              <button type="button" onclick={() => actions.nudgeOffset(-500)}
                >{ui.t('menu.sync.earlier')}</button
              >
              <output>{shiftLabel}</output>
              <button type="button" onclick={() => actions.nudgeOffset(500)}>{ui.t('menu.sync.later')}</button
              >
            </div>
            <button type="button" class="wide" disabled={ui.syncing} onclick={run(actions.syncByAudio)}
              >{ui.t('menu.sync.audio')}</button
            >
          </div>

          <div class="block">
            <span class="caption">{ui.t('menu.layout')}</span>
            <div class="seg" role="radiogroup" aria-label={ui.t('menu.layout')}>
              {#each ['bottom', 'side'] as const as l (l)}
                <button
                  type="button"
                  role="radio"
                  aria-checked={ui.settings.panel.layout === l}
                  class:on={ui.settings.panel.layout === l}
                  onclick={() => actions.setLayout(l)}>{ui.t(`menu.layout.${l}`)}</button
                >
              {/each}
            </div>
          </div>
        {/if}

        {#if ui.videos.length > 1}
          <div class="block">
            <span class="caption">{ui.t('menu.video')}</span>
            {#each ui.videos as v (v.index)}
              <button
                type="button"
                role="menuitemradio"
                aria-checked={v.current}
                class="item"
                onclick={run(() => actions.selectVideo(v.index))}
              >
                {v.current ? '● ' : ''}{ui.t('menu.video.item', {
                  n: v.index + 1,
                  w: Math.round(v.width),
                  h: Math.round(v.height),
                })}
              </button>
            {/each}
          </div>
        {/if}
      {/if}

      <button type="button" class="item" role="menuitem" onclick={actions.toggleFullscreen}
        >{ui.t('menu.fullscreen')}</button
      >
      <button type="button" class="item settings" role="menuitem" onclick={run(actions.openSettings)}
        >{ui.t('menu.settings')}</button
      >
    </div>
  {/if}
</div>

<style>
  .launcher {
    position: absolute;
    top: 12px;
    left: 12px;
    font-size: 14px;
  }

  .launcher.left {
    left: auto;
    right: 12px;
  }

  .fab {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    padding: 0;
    border: 1px solid var(--hairline);
    border-radius: 50%;
    cursor: pointer;
    box-shadow: var(--shadow);
    transition: transform 0.2s var(--spring);
  }

  .fab:hover {
    transform: scale(1.08);
  }

  .fab :global(svg) {
    width: 28px;
    height: auto;
    color: var(--text);
  }

  .menu {
    margin-top: 8px;
    width: 290px;
    max-height: calc(100cqh - 80px);
    overflow: auto;
    padding: 6px;
    border: 1px solid var(--hairline);
    border-radius: 18px;
    background: var(--bg-card);
    box-shadow: var(--shadow);
    display: flex;
    flex-direction: column;
  }

  .block {
    display: grid;
    gap: 6px;
    padding: 10px 10px 12px;
  }

  .block + .block {
    border-top: 1px solid var(--hairline);
  }

  .caption {
    display: block;
    font-size: 12px;
    font-weight: 700;
    color: var(--text-muted);
  }

  .title {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    padding: 0;
    border: 0;
    background: none;
    text-align: left;
    cursor: pointer;
  }

  .name {
    font-size: 16px;
    font-weight: 800;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .edit {
    flex: none;
    font-size: 13px;
    font-weight: 700;
    color: var(--accent);
  }

  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .row.small {
    padding: 4px 8px;
    font-size: 13px;
  }

  .grow {
    min-width: 0;
  }

  .label {
    display: block;
    font-weight: 700;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .hint {
    margin: 0;
    color: var(--text-muted);
    font-size: 13px;
  }

  .switch {
    position: relative;
    flex: none;
    width: 42px;
    height: 24px;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: var(--chip-bg);
    cursor: pointer;
    transition: background 0.2s;
  }

  .switch .knob {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: var(--text);
    transition: transform 0.25s var(--spring);
  }

  .switch[aria-checked='true'] {
    background: var(--accent);
  }

  .switch[aria-checked='true'] .knob {
    background: var(--on-accent);
    transform: translateX(18px);
  }

  .link.more {
    align-self: flex-start;
    margin: 2px 8px;
    padding: 4px 0;
    color: var(--text-muted);
  }

  .link {
    justify-self: start;
    padding: 0;
    border: 0;
    background: none;
    color: var(--accent);
    font-weight: 700;
    font-size: 13px;
    cursor: pointer;
  }

  .sources {
    display: grid;
    gap: 2px;
  }

  .sources > button,
  .item {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 8px 10px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    text-align: left;
    cursor: pointer;
  }

  .sources > button:hover,
  .item:hover {
    background: var(--chip-bg);
  }

  .ico {
    display: inline-grid;
    place-items: center;
    width: 22px;
    height: 22px;
    border-radius: 7px;
    background: var(--chip-bg);
    font-size: 11px;
  }

  .sync {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 6px;
  }

  .sync output {
    min-width: 64px;
    text-align: center;
    font-size: 12px;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  .sync button,
  .wide,
  .seg button {
    padding: 7px 8px;
    border: 0;
    border-radius: 10px;
    background: var(--chip-bg);
    font-weight: 700;
    font-size: 13px;
    cursor: pointer;
  }

  .sync button:hover,
  .wide:hover,
  .seg button:hover {
    background: var(--hairline);
  }

  .seg {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 4px;
  }

  .seg button.on {
    background: var(--accent);
    color: var(--on-accent);
  }

  .settings {
    margin-top: 2px;
    color: var(--text-muted);
    font-weight: 700;
  }

  select {
    background: var(--chip-bg);
    border: 1px solid var(--hairline);
    border-radius: 6px;
    padding: 2px 4px;
  }

  select option {
    color: #111;
  }
</style>
