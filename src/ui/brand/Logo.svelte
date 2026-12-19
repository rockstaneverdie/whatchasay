<script lang="ts">
  import Mascot from './Mascot.svelte';
  import { WORDMARK } from './wordmark';

  /**
   * The logo: the mascot in its "?" pose and the wordmark in Nunito ExtraBold (outlines generated
   * by scripts/gen-brand.mjs). `live` makes the mascot a real one: it rests as "?" and on hover
   * replays the moment it gets confused (calm face → "?").
   */
  let { class: cls = '', label, live = false }: { class?: string; label?: string; live?: boolean } = $props();

  // Mark spans x 20…106, y 26…86 in its own units; it is as tall as the wordmark.
  const scale = WORDMARK.height / 60;
  // Stroke half-width and dot radius included (x 24…104, y 22…86), so the "?" is never cut.
  const markW = 80 * scale;
  const top = 4 * scale;
  const height = Math.ceil(WORDMARK.height + top);
  const gap = 0.18 * WORDMARK.height;
  const width = Math.ceil(markW + gap + WORDMARK.width);

  let mood = $state<'curious' | 'idle'>('curious');
  let timer: ReturnType<typeof setTimeout> | undefined;

  function replay() {
    clearTimeout(timer);
    mood = 'idle';
    timer = setTimeout(() => (mood = 'curious'), 420);
  }
</script>

{#if live}
  <span class="live {cls}" role={label ? 'img' : undefined} aria-label={label} onpointerenter={replay}>
    <Mascot {mood} size={0} class="m" />
    <svg viewBox="0 0 {WORDMARK.width} {WORDMARK.height}" aria-hidden="true"
      ><path d={WORDMARK.d} fill="currentColor" /></svg
    >
  </span>
{:else}
  <svg
    class={cls}
    role={label ? 'img' : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : 'true'}
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 {width} {height}"
    ><g transform="scale({scale.toFixed(4)}) translate(-24 -22)"
      ><path
        d="M28 46L52 50.5M72 42A14 14 0 1 1 95.9 49.9C91 53 86 55 86 60"
        fill="none"
        stroke="currentColor"
        stroke-width="8"
        stroke-linecap="round"
        stroke-linejoin="round"
      /><circle cx="40" cy="78" r="8" fill="currentColor" /><circle
        cx="86"
        cy="78"
        r="8"
        fill="currentColor"
      /></g
    ><path
      transform="translate({(markW + gap).toFixed(2)} {top.toFixed(2)})"
      d={WORDMARK.d}
      fill="currentColor"
    /></svg
  >
{/if}

<style>
  .live {
    display: inline-flex;
    align-items: center;
    gap: 0.22em;
    height: 1em;
  }

  .live :global(.m) {
    height: 1.25em;
    width: auto;
  }

  .live svg {
    height: 0.82em;
    width: auto;
  }
</style>
