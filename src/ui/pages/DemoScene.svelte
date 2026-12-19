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
      level: settings.level,
      outLang: settings.outLang,
      mode: 'short',
      onlyPast: false,
    };
    cancel = explainOnce(req, {
      onChunk: (c) => (text += c),
      onDone: (r) => {
        result = r;
        text = r.text;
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
        type: result.type,
        show: 'WhatchaSay? demo',
        time: 0,
      },
    });
    saved = true;
    onstate?.('saved');
  }

  const plain = (s: string) => s.replace(/\*\*/g, '');
</script>

<div class="scene" class:disabled={!ready}>
  <div class="frame" aria-hidden="true">
    <span class="label">{t('wel.try.lead')}</span>
  </div>
  <div class="panel">
    {#each LINES as line (line.id)}
      <p class="line" class:current={active?.line === line.id}>
        <span class="speaker">{line.speaker}</span>
        {#each tokens(line) as group, gi (gi)}
          {#if group[0]?.mark}
            <button
              type="button"
              class="group hl"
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
      {#if active?.line === line.id}
        <div class="card" role="status" aria-live="polite" aria-busy={busy}>
          <span class="chead">
            {#if result}
              <span class="chip">{translate(settings.uiLang, `type.${result.type}` as MessageKey)}</span>
            {/if}
          </span>
          {#if error}
            <p class="err">{error}</p>
          {:else if !text}
            <div class="skeleton"><span></span><span class="short"></span></div>
          {:else}
            <p>{plain(text)}</p>
          {/if}
          {#if result}
            <button type="button" class="save" class:done={saved} disabled={saved} onclick={save}
              >{saved ? '✓' : '★'} {translate(settings.uiLang, 'card.toPhrasebook')}</button
            >
          {/if}
        </div>
      {/if}
    {/each}
  </div>
</div>

<style>
  .scene {
    display: grid;
    grid-template-columns: 1.15fr 1fr;
    min-height: 320px;
    border-radius: var(--r-l);
    overflow: hidden;
    background: #111113;
    color: #f4f3ef;
  }

  .frame {
    display: grid;
    align-items: end;
    padding: 20px;
    background:
      radial-gradient(120% 90% at 30% 20%, #34302a 0%, transparent 60%),
      linear-gradient(160deg, #1d1c1a, #0b0b0c);
  }

  .label {
    font-size: 13px;
    color: rgba(244, 243, 239, 0.6);
  }

  .panel {
    display: grid;
    align-content: center;
    gap: 14px;
    padding: 24px 22px;
    background: rgba(12, 12, 14, 0.72);
  }

  .line {
    margin: 0;
    font-size: 20px;
    font-weight: 650;
    line-height: 1.45;
    color: rgba(244, 243, 239, 0.55);
  }

  .line.current {
    color: #f4f3ef;
  }

  .speaker {
    display: block;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.06em;
    color: rgba(244, 243, 239, 0.45);
  }

  .group {
    display: inline;
    min-height: 0;
    padding: 2px 0;
    border: 0;
    border-radius: 3px;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: help;
    text-decoration: underline transparent 2px;
    text-underline-offset: 5px;
  }

  .group,
  .group:active,
  .group:hover {
    box-shadow: none;
    transform: none;
  }

  .group:hover {
    text-decoration-color: currentColor;
  }

  .group.hl {
    padding: 0 3px;
    background: var(--mark);
    color: var(--on-mark);
  }

  .card {
    display: grid;
    gap: 8px;
    padding: 14px 16px;
    border-radius: var(--r-m);
    background: #f4f3ef;
    color: #0d0d0e;
    font-size: 15px;
  }

  .card p {
    margin: 0;
  }

  .chead {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .chip {
    justify-self: start;
    padding: 0 8px;
    border-radius: 5px;
    background: var(--mark);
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

  @media (max-width: 720px) {
    .scene {
      grid-template-columns: 1fr;
    }

    .frame {
      min-height: 120px;
    }
  }
</style>
