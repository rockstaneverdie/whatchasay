<script lang="ts">
  import Mascot from '../brand/Mascot.svelte';
  import type { Mood } from '../brand/mascot-shapes';

  /**
   * The mascot talking: it explains each step in a short line of its own instead of paragraphs of
   * interface text. One per screen (D-025).
   */
  interface Props {
    mood: Mood | 'hello';
    text: string;
    size?: number;
    /** Bubble beside the mascot (row) or under it (column). */
    layout?: 'row' | 'column';
    follow?: boolean;
    /** Smaller type for the toolbar popup. */
    compact?: boolean;
  }

  let { mood, text, size = 150, layout = 'column', follow = true, compact = false }: Props = $props();
</script>

<div class="speech {layout}" class:compact>
  <div class="face"><Mascot {mood} {size} {follow} react sparks label="WhatchaSay?" /></div>
  <!-- Silent unless there is something to say. -->
  {#key text}
    {#if text}<p class="bubble" aria-live="polite">{text}</p>{/if}
  {/key}
</div>

<style>
  .speech {
    display: grid;
    gap: 14px;
    justify-items: center;
  }

  .speech.row {
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    justify-items: start;
  }

  .face {
    display: grid;
    place-items: center;
    color: var(--text);
  }

  .bubble {
    position: relative;
    margin: 0;
    max-width: 30ch;
    padding: 14px 18px;
    border: 2.5px solid var(--text);
    border-radius: 22px;
    background: var(--surface);
    font-size: 16px;
    font-weight: 700;
    line-height: 1.4;
    box-shadow: 4px 4px 0 var(--text);
    animation: pop-in 0.35s cubic-bezier(0.34, 1.56, 0.64, 1);
  }

  /* The tail points at the mascot: up in a column, left in a row. */
  .bubble::before,
  .bubble::after {
    content: '';
    position: absolute;
    border-style: solid;
  }

  .column .bubble::before {
    left: 50%;
    top: -14px;
    margin-left: -12px;
    border-width: 0 12px 14px;
    border-color: transparent transparent var(--text);
  }

  .column .bubble::after {
    left: 50%;
    top: -9px;
    margin-left: -8px;
    border-width: 0 8px 10px;
    border-color: transparent transparent var(--surface);
  }

  .row .bubble::before {
    top: 50%;
    left: -14px;
    margin-top: -12px;
    border-width: 12px 14px 12px 0;
    border-color: transparent var(--text) transparent transparent;
  }

  .row .bubble::after {
    top: 50%;
    left: -9px;
    margin-top: -8px;
    border-width: 8px 10px 8px 0;
    border-color: transparent var(--surface) transparent transparent;
  }

  .compact .bubble {
    padding: 10px 13px;
    border-width: 2px;
    border-radius: 16px;
    font-size: 14px;
    box-shadow: 3px 3px 0 var(--text);
  }

  @keyframes pop-in {
    from {
      opacity: 0;
      transform: translateY(6px) scale(0.96);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .bubble {
      animation: none;
    }
  }
</style>
