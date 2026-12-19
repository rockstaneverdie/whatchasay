<script lang="ts">
  import { onDestroy } from 'svelte';
  import type { ExplainRequest, ExplainResult } from '../../core/ai/types';
  import { sendBg } from '../../core/messaging/types';
  import type { Settings } from '../../core/storage/settings';
  import { translate, type MessageKey } from '../../i18n';
  import type { PageKey } from '../../i18n/pages';
  import { explainOnce } from './demo-explain';

  interface Props {
    settings: Settings;
    t: (key: PageKey, params?: Record<string, string | number>) => string;
    ready: boolean;
    /** The page's mascot reacts to the demo (the card has none of its own). */
    onstate?: (s: 'idle' | 'loading' | 'done' | 'saved' | 'error') => void;
  }

  let { settings, t, ready, onstate }: Props = $props();

  /** Invented lines (TZ 3.3: no copyrighted dialogue anywhere in the repo). */
  const LINES = [
    { id: 1, speaker: 'MAYA', text: "Okay, you're on in five. Break a leg!", marks: ['Break a leg'] },
    { id: 2, speaker: 'LEO', text: "Thanks. Honestly, I'm a total wreck.", marks: ['a total wreck'] },
    { id: 3, speaker: 'MAYA', text: "Relax. You've got this in the bag.", marks: ['in the bag'] },
  ];

  type Token = { text: string; mark?: string; word: boolean };

  function tokens(line: (typeof LINES)[number]): Token[][] {
    // Groups: a marked expression is one group, every other word is its own group.
    const out: Token[][] = [];
    let rest = line.text;
    while (rest) {
      const mark = line.marks.find((m) => rest.startsWith(m));
      if (mark) {
        out.push(mark.split(/(\s+)/).map((p) => ({ text: p, mark, word: /\S/.test(p) })));
        rest = rest.slice(mark.length);
        continue;
      }
      const m = /^(\s+|[^\s]+)/.exec(rest)!;
      out.push([{ text: m[0], word: /\S/.test(m[0]) }]);
      rest = rest.slice(m[0].length);
    }
    return out;
  }

  let active = $state<{ line: number; focus: string } | null>(null);
  let text = $state('');
  let quick = $state<{ literal?: string; meaning?: string }>({});
  let result = $state<ExplainResult | null>(null);
  let error = $state('');
  let busy = $state(false);
  let saved = $state(false);
  let cancel: (() => void) | null = null;

  onDestroy(() => cancel?.());

  const clean = (w: string) => w.replace(/^[^\p{L}']+|[^\p{L}']+$/gu, '');

  function ask(lineId: number, focus: string) {
    if (!ready) return;
    cancel?.();
    active = { line: lineId, focus };
    text = '';
    quick = {};
    result = null;
    error = '';
    saved = false;
    busy = true;
    onstate?.('loading');
    const req: ExplainRequest = {
      media: { title: 'WhatchaSay? demo', synopsis: 'Backstage, minutes before a school play starts.' },
      transcriptHash: 'demo-v1',
      transcript: LINES.map(({ id, speaker, text }) => ({ id, speaker, text })),
      target: { cueId: lineId, focusText: focus },
      prev: LINES.filter((l) => l.id < lineId).map((l) => l.id),
      next: LINES.filter((l) => l.id > lineId).map((l) => l.id),
      outLang: settings.outLang,
      mode: 'short',
      onlyPast: false,
    };
    cancel = explainOnce(req, {
      onChunk: (c) => (text += c),
      onFields: (f) => (quick = { ...quick, ...f }),
      onDone: (r) => {
        result = r;
        text = r.text;
        quick = {
          ...(r.literal ? { literal: r.literal } : {}),
          ...(r.meaning ? { meaning: r.meaning } : {}),
        };
        busy = false;
        onstate?.('done');
      },
      onError: (code) => {
        const key = `error.${code}` as MessageKey;
        const msg = translate(settings.uiLang, key);
        error = msg === key ? translate(settings.uiLang, 'error.unknown') : msg;
        busy = false;
        onstate?.('error');
      },
    });
  }

  async function save() {
    if (!result || !active) return;
    const line = LINES.find((l) => l.id === active!.line)!;
    await sendBg({
      type: 'phrases/add',
      phrase: {
        phrase: result.expr ?? active.focus,
        cueText: line.text,
        explanation: result.text,
        ...(result.meaning ? { meaning: result.meaning } : {}),
        ...(result.literal ? { literal: result.literal } : {}),
        type: result.type,
        show: 'WhatchaSay? demo',
        time: 0,
      },
    });
    saved = true;
    onstate?.('saved');
  }

  const plain = (s: string) => s.replace(/\*\*/g, '');

  let current = $state(0);
  const line = $derived(LINES[current]!);

  function close() {
    cancel?.();
    cancel = null;
    active = null;
  }

  function show(i: number) {
    close();
    current = i;
  }

  /** A click anywhere but the card (and the words, which open a new one) closes the card. */
  function onScenePointer(e: PointerEvent) {
    if (!active) return;
    const el = e.target as Element;
    if (el.closest('.card') || el.closest('.group')) return;
    close();
  }
</script>

<!--
  Looks like a real video with our subtitles: one line at the bottom centre, the explanation card
  above the phrase, closed by a click anywhere else.
-->
<svelte:window onkeydown={(e) => e.key === 'Escape' && active && close()} />

<!-- svelte-ignore a11y_no_static_element_interactions (a pointer shortcut; Esc closes the card from the keyboard) -->
<div class="scene" class:disabled={!ready} onpointerdown={onScenePointer}>
  <span class="label">{t('wel.try.lead')}</span>

  {#if active}
    <div class="card" role="status" aria-live="polite" aria-busy={busy}>
      {#if result}
        <span class="chip">{translate(settings.uiLang, `type.${result.type}` as MessageKey)}</span>
      {/if}
      {#if error}
        <p class="err">{error}</p>
      {:else if !text && !quick.meaning}
        <div class="skeleton"><span></span><span class="short"></span></div>
      {:else}
        {#if quick.meaning}
          <div class="quick">
            <strong class="phrase">{result?.expr ?? active.focus}</strong>
            {#if quick.literal}<span class="literal"
                >{translate(settings.uiLang, 'card.literal')} «{quick.literal}»</span
              >{/if}
            <span class="meaning">«{quick.meaning}»</span>
          </div>
        {/if}
        {#if text}<p>{plain(text)}</p>{/if}
      {/if}
      {#if result}
        <button type="button" class="save" class:done={saved} disabled={saved} onclick={save}
          >{saved ? '✓' : '★'} {translate(settings.uiLang, 'card.toPhrasebook')}</button
        >
      {/if}
      <span class="tail" aria-hidden="true"></span>
    </div>
  {/if}

  <p class="line">
    {#each tokens(line) as group, gi (`${line.id}-${gi}`)}
      {#if group[0]?.mark}
        <button
          type="button"
          class="group hl"
          class:focus={active?.focus === group[0].mark}
          disabled={!ready}
          onclick={() => ask(line.id, group[0]!.mark!)}>{group.map((g) => g.text).join('')}</button
        >
      {:else if group[0]?.word}
        <button
          type="button"
          class="group"
          disabled={!ready}
          onclick={() => ask(line.id, clean(group[0]!.text))}>{group[0].text}</button
        >
      {:else}{group[0]?.text}{/if}
    {/each}
  </p>

  <div class="lines">
    <button
      type="button"
      class="nav"
      aria-label="‹"
      disabled={current === 0}
      onclick={() => show(current - 1)}>‹</button
    >
    <span>{current + 1} / {LINES.length}</span>
    <button
      type="button"
      class="nav"
      aria-label="›"
      disabled={current === LINES.length - 1}
      onclick={() => show(current + 1)}>›</button
    >
  </div>
</div>

<style>
  .scene {
    position: relative;
    display: grid;
    align-content: end;
    justify-items: center;
    aspect-ratio: 16 / 9;
    min-height: 280px;
    padding: 18px 18px 9%;
    border-radius: var(--r-l);
    overflow: hidden;
    background:
      radial-gradient(110% 80% at 30% 25%, #3a342c 0%, transparent 60%),
      linear-gradient(160deg, #1d1c1a, #0b0b0c);
    color: #f4f3ef;
    container-type: inline-size;
  }

  .label {
    position: absolute;
    left: 16px;
    top: 14px;
    font-size: 13px;
    color: rgba(244, 243, 239, 0.6);
  }

  /* The subtitle line, as on a real video: bottom centre, a soft box hugging the words. */
  .line {
    margin: 0;
    max-width: 88%;
    padding: 0.05em 0.4em 0.1em;
    border-radius: 0.35em;
    background: rgba(12, 12, 14, 0.62);
    font-size: clamp(17px, 3.6cqw, 28px);
    font-weight: 800;
    line-height: 1.46;
    text-align: center;
    box-decoration-break: clone;
    -webkit-box-decoration-break: clone;
  }

  .group {
    display: inline;
    min-height: 0;
    padding: 0;
    border: 0;
    border-radius: 0.15em;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: help;
    text-decoration: underline transparent 0.08em;
    text-underline-offset: 0.16em;
  }

  .group,
  .group:active,
  .group:hover {
    box-shadow: none;
    transform: none;
  }

  .group:hover {
    text-decoration-color: var(--accent);
  }

  /* Phrases worth a click are hinted with a thin accent line; the explained one is filled. */
  .group.hl {
    box-shadow: inset 0 -0.12em 0 var(--accent);
  }

  .group.hl.focus {
    background: var(--accent);
    color: var(--on-accent);
    box-shadow:
      0.12em 0 0 var(--accent),
      -0.12em 0 0 var(--accent);
  }

  .lines {
    position: absolute;
    right: 12px;
    bottom: 10px;
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    color: rgba(244, 243, 239, 0.6);
  }

  .nav {
    width: 28px;
    min-height: 28px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: rgba(244, 243, 239, 0.12);
    color: #f4f3ef;
    font-size: 16px;
  }

  .card {
    position: relative;
    display: grid;
    gap: 8px;
    width: min(380px, 92%);
    margin-bottom: 14px;
    padding: 12px 14px;
    border-radius: 16px;
    background: #fbfaf7;
    color: #0d0d0e;
    font-size: 15px;
    line-height: 1.45;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.4);
    animation: pop 0.18s ease both;
  }

  @keyframes pop {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
  }

  .tail {
    position: absolute;
    left: 50%;
    bottom: -7px;
    width: 14px;
    height: 14px;
    margin-left: -7px;
    background: #fbfaf7;
    transform: rotate(45deg);
  }

  .card p {
    margin: 0;
  }

  .quick {
    display: grid;
    gap: 2px;
  }

  .phrase {
    font-weight: 800;
  }

  .literal {
    font-size: 13px;
    color: #6b6468;
  }

  .meaning {
    font-size: 17px;
    font-weight: 750;
  }

  .chip {
    justify-self: start;
    padding: 1px 8px;
    border-radius: 6px;
    background: var(--accent);
    color: var(--on-accent);
    font-size: 12px;
    font-weight: 700;
  }

  .err {
    color: #b3261e;
  }

  .save {
    justify-self: start;
    min-height: 32px;
    padding: 4px 12px;
    border-color: #0d0d0e;
    background: transparent;
    color: #0d0d0e;
  }

  .skeleton {
    display: grid;
    gap: 6px;
  }

  .skeleton span {
    height: 10px;
    border-radius: 4px;
    background: #dcdad3;
  }

  .skeleton .short {
    width: 60%;
  }

  .disabled .group {
    cursor: default;
  }

  @media (prefers-reduced-motion: reduce) {
    .card {
      animation: none;
    }
  }
</style>
