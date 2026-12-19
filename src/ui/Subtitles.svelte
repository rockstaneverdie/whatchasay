<script lang="ts">
  import Line from './Line.svelte';
  import type { OverlayActions } from './actions';
  import { describeClick } from './click-target';
  import type { ShadowSelection } from './host';
  import type { OverlayState } from './state.svelte';

  interface Props {
    ui: OverlayState;
    actions: OverlayActions;
    getSelection: () => ShadowSelection | null;
    onPickFile: () => void;
  }

  let { ui, actions, getSelection, onPickFile }: Props = $props();

  const cues = $derived(ui.track?.cues ?? []);
  const panel = $derived(ui.settings.panel);
  // At most the two most recent lines, like ordinary subtitles.
  const shown = $derived(ui.active.slice(-2));
  // Players show their control bar while the pointer moves over the video or playback is paused;
  // the subtitles step up out of its way, as YouTube's own captions do.
  const lifted = $derived(ui.launcherVisible || !ui.playing);

  function onClick(e: MouseEvent) {
    const hit = describeClick(e.target as Element, getSelection());
    if (!hit || hit.kind === 'seek') return;
    if (cues[hit.index]?.kind !== 'speech') return;
    actions.explain({
      cueIndex: hit.index,
      ...(hit.focusText ? { focusText: hit.focusText } : {}),
      ...(hit.anchorEl ? { anchorEl: hit.anchorEl } : {}),
      ...(hit.anchorRect ? { anchorRect: hit.anchorRect } : {}),
    });
  }
</script>

<!--
  Ordinary-looking subtitles where people expect them (bottom centre by default), in our type and
  colours. Each line is a soft box hugging the words, so little of the picture is covered; hovering a
  word underlines it, a click or a selection explains it.
-->
{#if !ui.track}
  <!-- No subtitles yet: say so where they would appear, with the one action that fixes it. -->
  <div
    class="subs empty interactive"
    class:top={panel.position === 'top'}
    style:--offset="{panel.offsetPct}%"
  >
    <span>{ui.t('panel.empty')}</span>
    <button type="button" class="icon-btn" onclick={actions.openSearch}>{ui.t('menu.subs.search')}</button>
    <button type="button" class="icon-btn" onclick={onPickFile}>{ui.t('panel.choose')}</button>
  </div>
{:else if shown.length > 0}
  <!-- Keyboard users explain via the E hotkey; clicks here are a pointer shortcut. -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <div
    class="subs interactive"
    class:top={panel.position === 'top'}
    class:lifted
    role="list"
    aria-label={ui.t('panel.label')}
    style:--font-scale={panel.fontScale}
    style:--offset="{panel.offsetPct}%"
    onclick={onClick}
  >
    {#each shown as i (cues[i]?.id)}
      {#if cues[i]}
        <Line cue={cues[i]} index={i} distance={0} active={true} {ui} plain />
      {/if}
    {/each}
  </div>
{/if}

<style>
  .subs {
    position: absolute;
    left: 50%;
    bottom: var(--offset, 12%);
    transform: translateX(-50%);
    display: grid;
    justify-items: center;
    gap: 0.18em;
    width: max-content;
    max-width: min(88%, 34em);
    font-size: calc(clamp(17px, 3.1cqw, 34px) * var(--font-scale, 1));
    line-height: 1.32;
    text-align: center;
  }

  .subs.empty {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 8px 8px 14px;
    border-radius: 999px;
    background: var(--sub-bg);
    color: var(--sub-text);
    font-size: 14px;
    font-weight: 700;
  }

  .subs.top {
    bottom: auto;
    top: var(--offset, 12%);
  }

  .subs {
    transition: bottom 0.2s ease;
  }

  .subs.lifted:not(.top) {
    bottom: calc(var(--offset, 12%) + min(60px, 16cqh));
  }

  @media (prefers-reduced-motion: reduce) {
    .subs {
      transition: none;
    }
  }
</style>
