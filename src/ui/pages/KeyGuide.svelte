<script lang="ts">
  import { onMount } from 'svelte';
  import type { ProviderDef } from '../../core/ai/catalog';
  import type { PageKey } from '../../i18n/pages';
  import { WORDMARK } from '../brand/wordmark';
  import ProviderTile from './ProviderTile.svelte';

  /**
   * A short animated how-to, played like a video: sign in, press the provider's "create key"
   * button, copy the key, paste it here. Drawn in our own style (not screenshots of the provider's
   * site), so it stays correct in both themes and both languages. Four scenes, about 13 s, plays
   * once; with reduced motion the scenes are still frames you step through.
   */
  interface Props {
    def: ProviderDef;
    t: (key: PageKey, params?: Record<string, string | number>) => string;
  }

  let { def, t }: Props = $props();

  const SCENE_MS = 3200;
  const SCENES = 4;

  let scene = $state(0);
  let playing = $state(false);
  let ended = $state(false);
  let still = $state(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let startedAt = 0;
  let remaining = SCENE_MS;

  const host = $derived.by(() => {
    try {
      return def.keyUrl ? new URL(def.keyUrl).host : def.name;
    } catch {
      return def.name;
    }
  });
  const button = $derived(def.keyButton ?? 'Create API key');
  const sample = $derived(`${(def.keyPlaceholder ?? 'key-').split(/[…/ ]/)[0] || 'key-'}••••••••••••`);
  const captions = $derived([
    t('guide.1', { site: host }),
    t('guide.2', { button }),
    t('guide.3'),
    t('guide.4'),
  ]);

  function schedule(ms: number) {
    clearTimeout(timer);
    startedAt = performance.now();
    remaining = ms;
    timer = setTimeout(advance, ms);
  }

  function advance() {
    if (scene < SCENES - 1) {
      scene++;
      schedule(SCENE_MS);
    } else {
      playing = false;
      ended = true;
    }
  }

  function play() {
    if (still) return;
    if (ended) {
      scene = 0;
      ended = false;
      remaining = SCENE_MS;
    }
    playing = true;
    schedule(remaining);
  }

  function pause() {
    clearTimeout(timer);
    remaining = Math.max(200, remaining - (performance.now() - startedAt));
    playing = false;
  }

  function go(i: number) {
    scene = i;
    ended = false;
    remaining = SCENE_MS;
    if (playing) schedule(SCENE_MS);
  }

  onMount(() => {
    still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!still) play();
    return () => clearTimeout(timer);
  });

  // Another provider picked: start its guide from the beginning.
  let shownFor = '';
  $effect(() => {
    const id = def.id;
    if (shownFor && shownFor !== id) {
      scene = 0;
      ended = false;
      remaining = SCENE_MS;
      if (!still) play();
    }
    shownFor = id;
  });
</script>

<div
  role="group"
  aria-label={t('guide.label')}
  class="guide"
  class:paused={!playing}
  class:still
  style:--scene-ms="{SCENE_MS}ms"
>
  <div class="left">
    <div class="screen" aria-hidden="true">
      <div class="bar"><span class="addr">{scene === 3 ? 'WhatchaSay?' : host}</span></div>
      {#key `${scene}-${def.id}-${ended}`}
        <div class="view s{scene}">
          {#if scene === 0}
            <div class="panel signin">
              <ProviderTile {def} size={30} />
              <strong>{t('guide.signin')}</strong>
              <span class="field"></span>
              <span class="field short"></span>
              <span class="cta press">{t('guide.continue')}</span>
            </div>
          {:else if scene === 1}
            <div class="page">
              <div class="head">
                <strong>API keys</strong>
                <span class="cta dark press">{button}</span>
              </div>
              <span class="row"></span>
              <span class="row"></span>
              <span class="row new"></span>
            </div>
          {:else if scene === 2}
            <div class="panel dialog">
              <strong>API key</strong>
              <div class="keybox">
                <code>{sample}</code>
                <span class="copy press">⧉</span>
              </div>
              <span class="chip">{t('guide.copied')}</span>
            </div>
          {:else}
            <div class="panel ours">
              <svg class="word" viewBox="0 0 {WORDMARK.width} {WORDMARK.height}"
                ><path d={WORDMARK.d} fill="currentColor" /></svg
              >
              <span class="label">{t('guide.paste')}</span>
              <span class="input"><span class="typed">{sample}</span></span>
              <span class="ok">✓ {t('w.ai.connected')}</span>
            </div>
          {/if}
          <span class="cursor"></span>
        </div>
      {/key}
    </div>
    <div class="controls">
      {#if !still}
        <button
          type="button"
          class="play"
          aria-label={playing ? t('guide.pause') : ended ? t('guide.replay') : t('guide.play')}
          onclick={() => (playing ? pause() : play())}
        >
          {#if playing}
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"
              ><path d="M7 5h3v14H7zM14 5h3v14h-3z" fill="currentColor" /></svg
            >
          {:else if ended}
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"
              ><path
                d="M12 5a7 7 0 1 1-6.6 4.7"
                fill="none"
                stroke="currentColor"
                stroke-width="2.2"
                stroke-linecap="round"
              /><path
                d="M4 4v5h5"
                fill="none"
                stroke="currentColor"
                stroke-width="2.2"
                stroke-linecap="round"
              /></svg
            >
          {:else}
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"
              ><path d="M8 5l11 7-11 7z" fill="currentColor" /></svg
            >
          {/if}
        </button>
      {/if}
      <span class="hint muted">{t('guide.label')}</span>
    </div>
  </div>

  <ol class="chapters">
    {#each captions as c, i (i)}
      <li
        class:past={i < scene || (i === scene && ended)}
        class:now={i === scene && !ended}
        aria-current={i === scene ? 'step' : undefined}
      >
        <button type="button" onclick={() => go(i)}>
          <span class="num">{i + 1}</span>
          <span class="text">{c}</span>
        </button>
        {#key `${scene}-${i}-${ended}`}<span class="fill" aria-hidden="true"></span>{/key}
      </li>
    {/each}
  </ol>
</div>

<style>
  .guide {
    display: grid;
    grid-template-columns: minmax(0, 1.5fr) minmax(190px, 1fr);
    gap: 18px;
    align-items: start;
  }

  .left {
    display: grid;
    gap: 10px;
  }

  @media (max-width: 640px) {
    .guide {
      grid-template-columns: 1fr;
    }
  }

  /* A browser-like frame, 16:9; everything inside is placed in % so the cursor lands on target. */
  .screen {
    position: relative;
    aspect-ratio: 16 / 9;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: 14px;
    background: var(--sunken);
    container-type: inline-size;
  }

  .bar {
    position: absolute;
    inset: 0 0 auto;
    height: 12%;
    display: flex;
    align-items: center;
    padding: 0 3%;
    background: var(--surface);
    border-bottom: 1px solid var(--line);
  }

  .addr {
    padding: 0.4cqw 2cqw;
    border-radius: 99px;
    background: var(--sunken);
    font-size: 2.4cqw;
    font-weight: 650;
    color: var(--muted);
  }

  .view {
    position: absolute;
    inset: 12% 0 0;
    animation: enter 0.35s ease both;
  }

  @keyframes enter {
    from {
      opacity: 0;
      transform: translateY(1.5%);
    }
  }

  .panel {
    position: absolute;
    display: grid;
    gap: 1.6cqw;
    padding: 3cqw;
    border: 1px solid var(--line);
    border-radius: 2.4cqw;
    background: var(--surface);
    font-size: 2.8cqw;
  }

  .signin {
    left: 32%;
    top: 8%;
    width: 36%;
    justify-items: start;
  }

  .field {
    width: 100%;
    height: 4.2cqw;
    border-radius: 1.2cqw;
    background: var(--sunken);
  }

  .field.short {
    width: 60%;
  }

  .cta {
    justify-self: stretch;
    padding: 1.2cqw 2cqw;
    border-radius: 1.4cqw;
    background: var(--sunken);
    font-size: 2.4cqw;
    font-weight: 750;
    text-align: center;
    white-space: nowrap;
  }

  .cta.dark {
    background: var(--text);
    color: var(--bg);
  }

  .page {
    position: absolute;
    inset: 8% 6%;
    display: grid;
    align-content: start;
    gap: 2.4cqw;
    font-size: 3cqw;
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .row {
    height: 5cqw;
    border-radius: 1.4cqw;
    background: var(--surface);
    border: 1px solid var(--line);
  }

  .row.new {
    border-color: var(--accent);
    opacity: 0;
    animation: appear var(--scene-ms) step-end both;
    animation-name: row-in;
  }

  .dialog {
    left: 22%;
    top: 16%;
    width: 56%;
  }

  .keybox {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 2cqw;
    padding: 1.4cqw 2cqw;
    border-radius: 1.4cqw;
    background: var(--sunken);
  }

  code {
    font:
      650 2.6cqw ui-monospace,
      'Cascadia Mono',
      Consolas,
      monospace;
  }

  .copy {
    padding: 0.4cqw 1.2cqw;
    border-radius: 1cqw;
    background: var(--surface);
    font-size: 2.8cqw;
  }

  .chip {
    justify-self: end;
    padding: 0.6cqw 1.8cqw;
    border-radius: 99px;
    background: var(--text);
    color: var(--bg);
    font-size: 2.2cqw;
    font-weight: 700;
    opacity: 0;
    animation: chip var(--scene-ms) ease both;
  }

  .ours {
    left: 20%;
    top: 12%;
    width: 60%;
  }

  .word {
    height: 3.6cqw;
    width: auto;
    color: var(--text);
  }

  .label {
    font-weight: 650;
  }

  .input {
    display: block;
    height: 5.6cqw;
    padding: 0 2cqw;
    border: 1.5px solid var(--accent);
    border-radius: 1.4cqw;
    background: var(--surface);
    overflow: hidden;
  }

  .typed {
    display: inline-block;
    overflow: hidden;
    white-space: nowrap;
    font:
      650 2.6cqw/5.6cqw ui-monospace,
      'Cascadia Mono',
      Consolas,
      monospace;
    animation: type var(--scene-ms) steps(16) both;
  }

  .ours .ok {
    font-weight: 750;
    color: var(--accent-text);
    opacity: 0;
    animation: chip var(--scene-ms) ease both;
    animation-delay: calc(var(--scene-ms) * 0.1);
  }

  /* The pointer and its click. */
  .cursor {
    position: absolute;
    width: 3.4cqw;
    height: 3.4cqw;
    margin: -0.4cqw 0 0 -0.4cqw;
    background: no-repeat center / contain
      url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M4 2l15 11-7 1-3 7z' fill='%23161214' stroke='white' stroke-width='1.5' stroke-linejoin='round'/%3E%3C/svg%3E");
    animation: var(--cursor) var(--scene-ms) cubic-bezier(0.45, 0, 0.2, 1) both;
    pointer-events: none;
  }

  .cursor::after {
    content: '';
    position: absolute;
    left: -60%;
    top: -60%;
    width: 120%;
    height: 120%;
    border-radius: 50%;
    border: 0.4cqw solid var(--accent);
    opacity: 0;
    animation: click var(--scene-ms) ease both;
  }

  .press {
    animation: press var(--scene-ms) ease both;
  }

  .s0 {
    --cursor: ws-guide-cur0;
  }
  .s1 {
    --cursor: ws-guide-cur1;
  }
  .s2 {
    --cursor: ws-guide-cur2;
  }
  .s3 {
    --cursor: ws-guide-cur3;
  }

  @keyframes -global-ws-guide-cur0 {
    0%,
    10% {
      left: 86%;
      top: 92%;
    }
    50%,
    100% {
      left: 52%;
      top: 76%;
    }
  }

  @keyframes -global-ws-guide-cur1 {
    0%,
    10% {
      left: 30%;
      top: 85%;
    }
    50%,
    100% {
      left: 84%;
      top: 15%;
    }
  }

  @keyframes -global-ws-guide-cur2 {
    0%,
    10% {
      left: 40%;
      top: 90%;
    }
    50%,
    100% {
      left: 72%;
      top: 44%;
    }
  }

  @keyframes -global-ws-guide-cur3 {
    0%,
    8% {
      left: 70%;
      top: 90%;
      opacity: 1;
    }
    30% {
      left: 40%;
      top: 49%;
      opacity: 1;
    }
    40%,
    100% {
      left: 40%;
      top: 49%;
      opacity: 0;
    }
  }

  @keyframes click {
    0%,
    54% {
      opacity: 0;
      transform: scale(0.4);
    }
    58% {
      opacity: 1;
    }
    72%,
    100% {
      opacity: 0;
      transform: scale(1.4);
    }
  }

  @keyframes press {
    0%,
    54% {
      filter: none;
      transform: none;
    }
    58% {
      transform: scale(0.96);
      filter: brightness(0.9);
    }
    66%,
    100% {
      transform: none;
      filter: none;
    }
  }

  @keyframes row-in {
    0%,
    60% {
      opacity: 0;
    }
    61%,
    100% {
      opacity: 1;
    }
  }

  @keyframes chip {
    0%,
    62% {
      opacity: 0;
      transform: translateY(20%);
    }
    70%,
    100% {
      opacity: 1;
      transform: none;
    }
  }

  @keyframes type {
    0%,
    32% {
      max-width: 0;
    }
    62%,
    100% {
      max-width: 100%;
    }
  }

  /* Paused: every running animation holds where it is. */
  .paused .view,
  .paused .view *,
  .paused .view *::after,
  .paused .fill {
    animation-play-state: paused;
  }

  /* Reduced motion: each scene is a still frame in its final state; the pointer is hidden. */
  .still .view,
  .still .view * {
    animation: none !important;
  }

  .still .cursor {
    display: none;
  }

  .still .row.new,
  .still .chip,
  .still .ours .ok {
    opacity: 1;
  }

  .controls {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .play {
    width: 36px;
    min-height: 36px;
    padding: 0;
    border-radius: 50%;
  }

  .hint {
    font-size: 13px;
  }

  /* The steps beside the picture, like chapters of a video: the current one fills up. */
  .chapters {
    display: grid;
    align-content: start;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .chapters li {
    position: relative;
    overflow: hidden;
    border-radius: 12px;
  }

  .chapters button {
    position: relative;
    z-index: 1;
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 10px;
    align-items: center;
    width: 100%;
    min-height: 48px;
    padding: 8px 10px;
    border: 0;
    background: transparent;
    color: var(--muted);
    text-align: left;
    font-weight: 650;
  }

  .chapters .now button,
  .chapters .past button {
    color: var(--text);
  }

  .num {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: var(--sunken);
    font-size: 12px;
    font-weight: 800;
  }

  .now .num,
  .past .num {
    background: var(--text);
    color: var(--bg);
  }

  .fill {
    position: absolute;
    inset: 0;
    background: var(--sunken);
    transform-origin: left;
    transform: scaleX(0);
  }

  .past .fill {
    transform: none;
    background: transparent;
  }

  .now .fill {
    animation: fill var(--scene-ms) linear both;
  }

  .still .now .fill {
    animation: none;
    transform: none;
  }

  @keyframes fill {
    to {
      transform: none;
    }
  }
</style>
