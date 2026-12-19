<script lang="ts">
  import {
    arrow,
    autoUpdate,
    computePosition,
    flip,
    offset,
    shift,
    type VirtualElement,
  } from '@floating-ui/dom';
  import { splitBold } from '../core/ai/response-parser';
  import { formatHotkey } from '../core/player/hotkeys';
  import type { MessageKey } from '../i18n';
  import type { OverlayActions } from './actions';
  import type { CardState, OverlayState } from './state.svelte';

  interface Props {
    ui: OverlayState;
    card: CardState;
    actions: OverlayActions;
    /** The overlay root: positioning boundary and fallback anchor. */
    root: HTMLElement;
  }

  let { ui, card, actions, root }: Props = $props();

  let el: HTMLDivElement | undefined = $state();
  let tailEl: HTMLSpanElement | undefined = $state();
  let moreOpen = $state(false);

  const segments = $derived(splitBold(card.text.trim()));
  const phrase = $derived(card.expr ?? card.target.focusText ?? '');
  const busy = $derived(card.status === 'loading' || card.status === 'streaming');
  const confLevel = $derived(card.confidence === 'high' ? 3 : card.confidence === 'medium' ? 2 : 1);

  function reference(): Element | VirtualElement {
    const t = card.target;
    if (t.anchorEl?.isConnected) return t.anchorEl;
    if (t.anchorRect) {
      const r = t.anchorRect;
      return { getBoundingClientRect: () => r };
    }
    // Panel hidden: point at the top centre of the video.
    return {
      getBoundingClientRect: () => {
        const r = root.getBoundingClientRect();
        return new DOMRect(r.left + r.width / 2, r.top + r.height * 0.6, 0, 0);
      },
    };
  }

  /**
   * Read it, then click anywhere else: the card goes away. Clicks on the card stay with it, and a
   * click on a subtitle word or line opens the next explanation instead (that handler runs too).
   * Playback is left as it is: a click on the video lets the player itself resume.
   */
  $effect(() => {
    const card = el;
    if (!card) return;
    const onDown = (e: PointerEvent) => {
      for (const n of e.composedPath()) {
        if (n === card) return;
        if (n instanceof Element && (n.classList.contains('line') || n.classList.contains('dialog'))) return;
      }
      actions.closeCard(false);
    };
    const doc = card.ownerDocument;
    doc.addEventListener('pointerdown', onDown, true);
    return () => doc.removeEventListener('pointerdown', onDown, true);
  });

  // FR-I3: above the phrase, flipping/shifting when there is no room. Stays inside the video box.
  $effect(() => {
    const floating = el;
    const tail = tailEl;
    if (!floating || !tail) return;
    void card.target;
    const ref = reference();
    const update = () =>
      computePosition(ref, floating, {
        placement: 'top',
        strategy: 'absolute',
        middleware: [
          offset(14),
          flip({ boundary: root, padding: 8 }),
          shift({ boundary: root, padding: 8 }),
          arrow({ element: tail, padding: 18 }),
        ],
      }).then(({ x, y, placement, middlewareData }) => {
        floating.style.left = `${x}px`;
        floating.style.top = `${y}px`;
        // The speech-bubble tail points at the phrase: below the card, or above it after a flip.
        floating.dataset.side = placement.startsWith('bottom') ? 'bottom' : 'top';
        tail.style.left = `${middlewareData.arrow?.x ?? 0}px`;
      });
    return autoUpdate(ref, floating, update, { animationFrame: false });
  });

  function errorText(): string {
    const e = card.error;
    if (!e) return '';
    if (e.code === 'rate-limit') {
      return card.retryInSec
        ? ui.t('error.rate-limit', { s: card.retryInSec })
        : ui.t('error.rate-limit.now');
    }
    const key = `error.${e.code}` as MessageKey;
    const known = ui.t(key);
    return known === key ? ui.t('error.unknown') : known;
  }
</script>

{#snippet thumb(down: boolean)}
  <svg
    viewBox="0 0 24 24"
    width="16"
    height="16"
    aria-hidden="true"
    style:transform={down ? 'rotate(180deg)' : undefined}
    ><path
      d="M7 11v9H4v-9h3zm2 9h8.2a2 2 0 0 0 2-1.6l1.2-6A2 2 0 0 0 18.4 10H14V6a2 2 0 0 0-2-2l-3 7v9z"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linejoin="round"
    /></svg
  >
{/snippet}

<div
  bind:this={el}
  class="card interactive"
  data-side="top"
  data-status={card.status}
  data-cached={card.cached}
  role="dialog"
  aria-modal="false"
  aria-label={card.type ? ui.t(`type.${card.type}`) : ui.t('card.loading')}
>
  <span class="tail" bind:this={tailEl} aria-hidden="true"></span>
  <div class="head">
    {#if card.type}
      <span class="chip">{ui.t(`type.${card.type}`)}</span>
    {:else if busy}
      <span class="chip ghost">{ui.t('card.loading')}</span>
    {/if}
    {#if card.cached}<span class="badge">{ui.t('card.cached')}</span>{/if}
    <span class="spacer"></span>
    {#if card.confidence}
      <span
        class="dots"
        title={ui.t(`confidence.${card.confidence}`)}
        aria-label={ui.t(`confidence.${card.confidence}`)}
      >
        {#each [1, 2, 3] as i (i)}<span class:on={i <= confLevel}></span>{/each}
      </span>
      {#if card.confidence === 'low'}<span class="unsure">{ui.t('card.lowConfidence')}</span>{/if}
    {/if}
    <button type="button" class="x" aria-label={ui.t('card.close')} onclick={() => actions.closeCard(false)}
      >×</button
    >
  </div>

  <div class="body" aria-live="polite" aria-busy={busy}>
    {#if card.status === 'error'}
      <p class="error">{errorText()}</p>
      <div class="row">
        {#if card.error?.code === 'no-key' || card.error?.code === 'bad-key' || card.error?.code === 'no-permission'}
          <button type="button" class="btn primary" onclick={actions.openSettings}
            >{ui.t('error.openSettings')}</button
          >
        {:else}
          <button
            type="button"
            class="btn primary"
            disabled={!!card.retryInSec && card.retryInSec > 0}
            onclick={actions.retryCard}>{ui.t('error.retry')}</button
          >
        {/if}
      </div>
    {:else if card.status === 'loading' && !card.text && !card.meaning}
      {#if card.retryInSec}
        <p class="muted">{ui.t('card.retrying', { s: card.retryInSec })}</p>
      {/if}
      <div class="skeleton" aria-hidden="true"><span></span><span></span><span class="short"></span></div>
    {:else}
      <!-- First the translation: word for word when it differs, then what it really means here. -->
      {#if card.meaning || card.literal}
        <div class="quick">
          {#if phrase}<span class="phrase">{phrase}</span>{/if}
          {#if card.literal}
            <span class="literal"><span class="lbl">{ui.t('card.literal')}</span> «{card.literal}»</span>
          {/if}
          {#if card.meaning}<span class="meaning">«{card.meaning}»</span>{/if}
        </div>
      {/if}
      <!-- A plain phrase needs no explanation once its translation is there. -->
      {#if (card.text && !(card.type === 'literal' && card.meaning)) || (busy && !card.meaning)}
        <p class="text">
          {#each segments as seg, i (i)}{#if seg.bold}<strong>{seg.text}</strong
              >{:else}{seg.text}{/if}{/each}{#if busy}<span class="caret"></span>{/if}
        </p>
      {/if}
      {#if card.result?.examples?.length}
        <ul class="examples">
          {#each card.result.examples as ex, i (i)}<li>{ex}</li>{/each}
        </ul>
      {/if}
    {/if}
  </div>

  {#if card.status === 'done'}
    <div class="actions">
      <button
        type="button"
        class="btn save"
        class:active={card.saved}
        title="{ui.t('card.save')} ({formatHotkey(ui.settings.hotkeys.save)})"
        aria-label={ui.t('card.save')}
        aria-pressed={!!card.saved}
        onclick={actions.saveCard}>{card.saved ? '✓' : '★'} {ui.t('card.toPhrasebook')}</button
      >
      {#if card.mode === 'short'}
        <button type="button" class="btn" onclick={actions.explainMore}>{ui.t('card.more')}</button>
      {/if}
      <button
        type="button"
        class="btn icon"
        title="{ui.t('card.repeat')} ({formatHotkey(ui.settings.hotkeys.repeat)})"
        aria-label={ui.t('card.repeat')}
        onclick={() => {
          const i = ui.track?.cues.findIndex((c) => c.id === card.cueId) ?? -1;
          actions.repeatCue(i);
        }}>↻</button
      >
      <span class="spacer"></span>
      <button
        type="button"
        class="btn icon"
        aria-label={ui.t('card.moreActions')}
        aria-expanded={moreOpen}
        title={ui.t('card.moreActions')}
        onclick={() => (moreOpen = !moreOpen)}>⋯</button
      >
    </div>
    {#if moreOpen}
      <!-- Copy, refresh and rating are rare: one click away instead of always in view. -->
      <div class="actions secondary">
        <button type="button" class="btn" onclick={actions.copyCard}>⧉ {ui.t('card.copy')}</button>
        <button type="button" class="btn" onclick={actions.refreshCard}>⟳ {ui.t('card.refresh')}</button>
        <span class="spacer"></span>
        <button
          type="button"
          class="btn icon"
          class:active={card.feedback === 'up'}
          aria-pressed={card.feedback === 'up'}
          title={ui.t('card.like')}
          aria-label={ui.t('card.like')}
          onclick={() => actions.rateCard('up')}>{@render thumb(false)}</button
        >
        <button
          type="button"
          class="btn icon"
          class:active={card.feedback === 'down'}
          aria-pressed={card.feedback === 'down'}
          title={ui.t('card.dislike')}
          aria-label={ui.t('card.dislike')}
          onclick={() => actions.rateCard('down')}>{@render thumb(true)}</button
        >
      </div>
    {/if}
  {/if}
  <div class="hint">{ui.t('card.hint')}</div>
</div>

<style>
  /* A comic speech-bubble tail: a rotated square with the card's border on two sides. */
  .tail {
    position: absolute;
    width: 14px;
    height: 14px;
    background: var(--bg-card);
    border: 1px solid var(--card-line);
    transform: rotate(45deg);
    pointer-events: none;
  }

  .card:global([data-side='top']) .tail {
    bottom: -8px;
    border-top: 0;
    border-left: 0;
  }

  .card:global([data-side='bottom']) .tail {
    top: -8px;
    border-bottom: 0;
    border-right: 0;
  }

  .card {
    position: absolute;
    left: 0;
    top: 0;
    width: min(360px, calc(100cqw - 24px));
    padding: 12px 14px 10px;
    --card-line: color-mix(in srgb, var(--text) 18%, transparent);
    border-radius: 18px;
    border: 1px solid var(--card-line);
    background: var(--bg-card);
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
    font-size: 15px;
    line-height: 1.4;
    z-index: 10;
  }

  .head {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 6px;
    min-height: 24px;
  }

  .chip {
    padding: 2px 9px;
    border-radius: 5px;
    background: var(--accent);
    color: var(--on-accent);
    font-size: 12px;
    font-weight: 700;
  }

  .chip.ghost {
    background: var(--chip-bg);
    color: var(--text-muted);
  }

  .badge {
    font-size: 11px;
    color: var(--text-muted);
  }

  .spacer {
    flex: 1;
  }

  .dots {
    display: inline-flex;
    gap: 3px;
  }

  /* Confidence: three small bars, quiet on purpose (it is a hint, not a control). */
  .dots span {
    width: 4px;
    height: 10px;
    border-radius: 1px;
    background: var(--hairline);
  }

  .dots span.on {
    background: var(--text-muted);
  }

  .unsure {
    font-size: 12px;
    color: var(--text);
    text-decoration: underline wavy var(--accent) 1.5px;
    text-underline-offset: 3px;
    font-weight: 600;
  }

  .x {
    border: 0;
    background: transparent;
    font-size: 20px;
    line-height: 1;
    cursor: pointer;
    color: var(--text-muted);
    padding: 0 2px;
  }

  .quick {
    display: grid;
    gap: 2px;
    margin-bottom: 6px;
  }

  .phrase {
    font-size: 15px;
    font-weight: 800;
  }

  .literal {
    font-size: 13px;
    color: var(--text-muted);
  }

  .lbl {
    font-weight: 700;
  }

  .meaning {
    font-size: 17px;
    font-weight: 750;
    line-height: 1.3;
  }

  .examples {
    display: grid;
    gap: 4px;
    margin: 8px 0 0;
    padding: 0 0 0 16px;
    font-size: 13.5px;
    color: var(--text-muted);
  }

  .text {
    margin: 0;
    white-space: pre-wrap;
  }

  .text strong {
    font-weight: 750;
  }

  .caret {
    display: inline-block;
    width: 0.5em;
    height: 1em;
    margin-left: 2px;
    vertical-align: -0.12em;
    background: var(--text-muted);
    animation: blink 1s steps(2) infinite;
  }

  @keyframes blink {
    50% {
      opacity: 0;
    }
  }

  .skeleton {
    display: flex;
    flex-direction: column;
    gap: 7px;
    padding: 4px 0;
  }

  .skeleton span {
    height: 11px;
    border-radius: 6px;
    background: linear-gradient(90deg, var(--chip-bg), var(--hairline), var(--chip-bg));
    background-size: 200% 100%;
    animation: shimmer 1.2s linear infinite;
  }

  .skeleton .short {
    width: 60%;
  }

  @keyframes shimmer {
    to {
      background-position: -200% 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .skeleton span,
    .caret {
      animation: none;
    }
  }

  .error {
    margin: 0 0 8px;
  }

  .muted {
    margin: 0 0 6px;
    color: var(--text-muted);
    font-size: 13px;
  }

  .row,
  .actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .actions {
    margin-top: 10px;
  }

  .btn {
    min-height: 28px;
    padding: 3px 10px;
    border: 0;
    border-radius: 999px;
    background: var(--chip-bg);
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
  }

  .btn:hover:not(:disabled) {
    background: var(--hairline);
  }

  .btn:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .actions.secondary {
    margin-top: 6px;
  }

  .btn.save {
    background: var(--accent);
    color: var(--on-accent);
  }

  .btn.icon {
    width: 30px;
    padding: 0;
  }

  .btn.primary {
    background: var(--accent);
    color: var(--on-accent);
  }

  .btn.active {
    background: var(--accent);
    color: var(--on-accent);
  }

  .hint {
    margin-top: 8px;
    font-size: 11px;
    color: var(--text-muted);
  }
</style>
