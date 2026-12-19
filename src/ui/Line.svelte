<script lang="ts">
  import type { Cue } from '../core/subtitles/types';
  import { markSaved, normalizeExpr } from '../core/storage/expr';
  import { tokenizeLines } from '../core/subtitles/word-timing';
  import { formatTime, lineStyle } from './line-style';
  import type { OverlayState } from './state.svelte';

  interface Props {
    cue: Cue;
    index: number;
    /** Signed distance from the focused cue; 0 for every active cue. */
    distance: number;
    active: boolean;
    ui: OverlayState;
    /**
     * Bottom subtitles: no timestamp, speaker or distance look; each display row is a text box that
     * hugs the words, like ordinary subtitles.
     */
    plain?: boolean;
  }

  let { cue, index, distance, active, ui, plain = false }: Props = $props();

  /** Display rows of words with their flat index. */
  const words = $derived.by(() => {
    let i = 0;
    return tokenizeLines(cue.lines).map((row) => row.map((text) => ({ text, i: i++ })));
  });
  const look = $derived(plain ? '' : lineStyle(distance, ui.reducedMotion));
  const near = $derived(plain || Math.abs(distance) <= 6);
  const flat = $derived(words.flat().map((w) => w.text));
  // Saved phrases coming up again, only near the active line (cheap enough while scrolling).
  const saved = $derived(near && cue.kind === 'speech' ? markSaved(flat, ui.savedExprs) : new Set<number>());
  // The words the open card explains get the accent.
  const focus = $derived.by(() => {
    const c = ui.card;
    if (!c || c.target.cueIndex !== index || !c.target.focusText) return new Set<number>();
    const want = normalizeExpr(c.target.focusText).split(' ').filter(Boolean);
    return markSaved(flat, [want]);
  });
</script>

<div
  class="line"
  class:active
  class:plain
  class:aux={cue.kind !== 'speech'}
  class:near
  data-index={index}
  data-cue-id={cue.id}
  role="listitem"
  style={look}
>
  {#if !plain}
    <button
      type="button"
      class="ts"
      data-seek={index}
      tabindex="-1"
      aria-label={ui.t('line.seek', { time: formatTime(cue.start) })}>{formatTime(cue.start)}</button
    >
    {#if cue.speaker}<span class="speaker">{cue.speaker}</span>{/if}
  {/if}
  <!-- Real spaces between words, so a selection copies as normal text. -->
  <!-- eslint-disable svelte/no-useless-mustaches -->
  {#each words as row, r (r)}
    <span class="row"
      ><span class="txt"
        >{#each row as word (word.i)}<span
            class="w"
            class:saved={saved.has(word.i)}
            class:focus={focus.has(word.i)}
            data-w={word.i}>{word.text}</span
          >{' '}{/each}</span
      ></span
    >
  {/each}
  <!-- eslint-enable svelte/no-useless-mustaches -->
</div>

<style>
  .line {
    position: relative;
    margin: 0 0 var(--gap-lines);
    padding-right: 1.4em;
    font-weight: var(--weight-idle);
    opacity: var(--o);
    transform: scale(var(--s));
    transform-origin: left center;
    filter: var(--f);
    transition:
      opacity var(--dur) var(--ease),
      transform var(--dur) var(--ease),
      filter var(--dur) var(--ease);
    cursor: pointer;
    overflow-wrap: anywhere;
    max-height: 60cqh;
    overflow: hidden;
    user-select: text;
  }

  .line.active {
    font-weight: var(--weight-active);
  }

  .row {
    display: block;
  }

  .speaker {
    display: block;
    font-size: 0.42em;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--text-muted);
    margin-bottom: 0.15em;
  }

  .aux {
    font-size: 0.55em;
    font-style: italic;
    font-weight: 500;
    color: var(--text-muted);
    cursor: default;
  }

  /* Bottom subtitles: centred rows, each a soft box hugging its words. */
  .line.plain {
    margin: 0;
    padding: 0;
    opacity: 1;
    transform: none;
    filter: none;
    transition: none;
    overflow: visible;
    max-height: none;
    font-weight: var(--weight-active);
  }

  .line.plain .row + .row {
    margin-top: 0.12em;
  }

  /*
   * A long row wraps inside its box. The box covers the font's whole ascent-to-descent area (about
   * 1.36em in Nunito), so the line height has to be taller than that plus the padding, or the
   * translucent boxes of the wrapped parts overlap and the overlap shows darker.
   */
  .line.plain .txt {
    padding: 0 0.4em 0.02em;
    line-height: 1.46;
    border-radius: 0.35em;
    background: var(--sub-bg);
    color: var(--sub-text, var(--text));
    text-shadow: var(--sub-shadow, none);
    box-decoration-break: clone;
    -webkit-box-decoration-break: clone;
  }

  .line.plain.aux {
    font-size: 0.7em;
  }

  .w {
    border-radius: 0.15em;
  }

  /* Words are the click targets: a clear underline on hover and a question cursor. */
  .line:not(.aux) .w {
    cursor: help;
    padding: 0.04em 0;
  }

  .line:not(.aux) .w:hover {
    text-decoration: underline 0.08em;
    text-decoration-color: var(--accent);
    text-underline-offset: 0.16em;
  }

  /* Selecting text marks it with the accent, like the explained words. */
  .line ::selection {
    background: var(--accent);
    color: var(--on-accent);
    -webkit-text-fill-color: var(--on-accent);
  }

  /* A phrase saved earlier: a thin accent line under it. */
  .w.saved {
    box-shadow: inset 0 -0.14em 0 var(--accent);
  }

  /* The words the open card explains. */
  .w.focus {
    background: var(--accent);
    color: var(--on-accent);
    box-shadow:
      0.12em 0 0 var(--accent),
      -0.12em 0 0 var(--accent);
    text-shadow: none;
  }

  /* Shadow-only mode: no glass behind, so nearby lines carry their own contrast. */
  :global(.root[data-text-bg='shadow']) .near:not(.plain) .row {
    filter: drop-shadow(0 1px 1.5px rgba(0, 0, 0, 0.9)) drop-shadow(0 0 6px rgba(0, 0, 0, 0.55));
  }

  .ts {
    position: absolute;
    right: 0;
    top: 0.2em;
    padding: 0.1em 0.3em;
    border: 0;
    border-radius: 0.4em;
    background: var(--chip-bg);
    font-size: 0.38em;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    opacity: 0;
    cursor: pointer;
    transition: opacity 150ms;
  }

  .line:hover .ts,
  .ts:focus-visible {
    opacity: 0.85;
  }
</style>
