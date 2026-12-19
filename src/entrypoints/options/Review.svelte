<script lang="ts">
  import { onMount } from 'svelte';
  import { sendBg } from '../../core/messaging/types';
  import type { SavedPhrase } from '../../core/storage/idb';
  import { normalizeExpr } from '../../core/storage/expr';
  import {
    duePhrases,
    gradePhrase,
    previewInterval,
    reviewStats,
    type Grade,
  } from '../../core/storage/review';
  import type { PageKey } from '../../i18n/pages';
  import Mascot from '../../ui/brand/Mascot.svelte';
  import { reviewMood, type ReviewPhase } from '../../ui/brand/moods';

  interface Props {
    t: (key: PageKey, params?: Record<string, string | number>) => string;
    typeLabel: (type: string) => string;
  }

  let { t, typeLabel }: Props = $props();

  const GRADES: Grade[] = ['again', 'hard', 'good', 'easy'];

  let queue = $state<SavedPhrase[]>([]);
  let shown = $state(false);
  let done = $state(0);
  let stats = $state({ total: 0, due: 0 });
  let loaded = $state(false);

  const current = $derived(queue[0] ?? null);
  /** A short reaction to the last answer before the next card. */
  let reaction = $state<'remembered' | 'forgot' | null>(null);
  const phase = $derived<ReviewPhase>(
    reaction ?? (stats.total === 0 ? 'empty' : !current ? 'done' : shown ? 'answer' : 'question'),
  );

  async function refresh() {
    [queue, stats] = await Promise.all([duePhrases(100), reviewStats()]);
    loaded = true;
  }

  onMount(() => {
    void refresh();
    const onKey = (e: KeyboardEvent) => {
      if (!current || (e.target as HTMLElement).closest('input, textarea, select')) return;
      if (!shown && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        shown = true;
      } else if (shown && /^Digit[1-4]$/.test(e.code)) {
        e.preventDefault();
        void grade(GRADES[Number(e.code.slice(5)) - 1]!);
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  async function grade(g: Grade) {
    const p = current;
    if (!p?.id) return;
    reaction = g === 'again' ? 'forgot' : 'remembered';
    setTimeout(() => (reaction = null), 900);
    const next = await gradePhrase(p.id, g);
    done++;
    shown = false;
    // "Again" comes back within this session, at the end of the queue.
    queue = g === 'again' && next ? [...queue.slice(1), next] : queue.slice(1);
    stats = await reviewStats();
    void sendBg({ type: 'review/stats' }).catch(() => {}); // refreshes the toolbar badge
  }

  function span(ms: number): string {
    const min = Math.round(ms / 60_000);
    if (min < 60) return t('rev.min', { n: min });
    const days = ms / 86_400_000;
    if (days < 30) return t('rev.days', { n: Math.max(1, Math.round(days)) });
    return t('rev.months', { n: Math.round(days / 30) });
  }

  /** The line with the saved expression under the highlighter. */
  function parts(p: SavedPhrase): { text: string; hit: boolean }[] {
    const want = normalizeExpr(p.phrase);
    const tokens = p.cueText.split(/(\s+)/);
    const words = tokens.map((w) => normalizeExpr(w));
    const need = want.split(' ');
    for (let i = 0; i < tokens.length; i++) {
      const seq: number[] = [];
      let k = 0;
      for (let j = i; j < tokens.length && k < need.length; j++) {
        if (!/\S/.test(tokens[j]!)) continue;
        if (words[j] !== need[k]) break;
        seq.push(j);
        k++;
      }
      if (k === need.length && seq.length) {
        const a = seq[0]!;
        const b = seq.at(-1)!;
        return [
          { text: tokens.slice(0, a).join(''), hit: false },
          { text: tokens.slice(a, b + 1).join(''), hit: true },
          { text: tokens.slice(b + 1).join(''), hit: false },
        ];
      }
    }
    return [{ text: p.cueText, hit: false }];
  }

  const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
</script>

<section>
  <header>
    <Mascot mood={reviewMood(phase)} size={76} sparks class="rev-mascot" />
    <h1>{t('opt.tab.review')}</h1>
    {#if loaded && stats.total > 0}
      <p class="muted">{t('rev.stats', { done, due: stats.due, total: stats.total })}</p>
    {/if}
  </header>

  {#if !loaded}
    <div class="card skeleton" aria-busy="true"></div>
  {:else if stats.total === 0}
    <div class="empty">
      <p><strong>{t('rev.none.title')}</strong></p>
      <p class="muted">{t('rev.none.lead')}</p>
    </div>
  {:else if !current}
    <div class="empty">
      <p><strong>{t('rev.clear.title')}</strong></p>
      <p class="muted">{t('rev.clear.lead')}</p>
    </div>
  {:else}
    <article class="card" aria-live="polite">
      <p class="meta">
        <span class="chip">{typeLabel(current.type)}</span>
        <span class="muted">{current.show}{current.time ? ` · ${time(current.time)}` : ''}</span>
      </p>
      <p class="line">
        {#each parts(current) as part, i (i)}{#if part.hit}<mark>{part.text}</mark
            >{:else}{part.text}{/if}{/each}
      </p>
      {#if !shown}
        <p class="q">{t('rev.question', { phrase: current.phrase })}</p>
        <button type="button" class="primary show" onclick={() => (shown = true)}
          >{t('rev.show')} <kbd>Space</kbd></button
        >
      {:else}
        {#if current.meaning}
          <p class="meaning">«{current.meaning}»</p>
          {#if current.literal}<p class="muted">{t('anki.literal')} «{current.literal}»</p>{/if}
        {/if}
        {#if current.explanation}<p class="answer">{current.explanation.replace(/\*\*/g, '')}</p>{/if}
        {#if current.pageUrl}
          <a class="btn ghost scene" href={current.pageUrl} target="_blank" rel="noopener noreferrer"
            >▶ {t('rev.scene')}</a
          >
        {/if}
        <div class="grades" role="group" aria-label={t('rev.how')}>
          {#each GRADES as g, i (g)}
            <button type="button" class:mark={g === 'good'} onclick={() => grade(g)}>
              <span class="g">{t(`rev.${g}`)}</span>
              <span class="when">{span(previewInterval(current.srs, g))}</span>
              <kbd>{i + 1}</kbd>
            </button>
          {/each}
        </div>
      {/if}
    </article>
  {/if}
  <p class="muted note">{t('rev.note')}</p>
</section>

<style>
  header {
    display: grid;
    grid-template-columns: auto 1fr;
    column-gap: 18px;
    align-items: center;
    margin-bottom: 20px;
  }

  header :global(.rev-mascot) {
    grid-row: span 2;
  }

  h1 {
    margin: 0 0 4px;
    font-size: 28px;
    letter-spacing: -0.01em;
  }

  header p {
    margin: 0;
  }

  .card,
  .empty {
    padding: 28px;
    border: 1.5px solid var(--line);
    border-radius: var(--r-l);
    background: var(--surface);
  }

  .skeleton {
    height: 220px;
    background: var(--sunken);
  }

  .empty p {
    margin: 0 0 6px;
  }

  .meta {
    display: flex;
    gap: 10px;
    align-items: center;
    margin: 0 0 16px;
  }

  .chip {
    padding: 1px 8px;
    border-radius: 5px;
    background: var(--sunken);
    font-size: 12px;
    font-weight: 700;
  }

  .line {
    margin: 0;
    font-size: clamp(22px, 2.6vw, 30px);
    font-weight: 650;
    line-height: 1.35;
    letter-spacing: -0.01em;
  }

  mark {
    padding: 0 0.12em;
    background: var(--mark);
    color: var(--on-mark);
    border-radius: 3px;
  }

  .q {
    margin: 18px 0;
    color: var(--muted);
  }

  .show {
    gap: 10px;
  }

  .show kbd {
    background: transparent;
    color: inherit;
    border-color: currentColor;
  }

  .meaning {
    margin: 18px 0 2px;
    font-size: 22px;
    font-weight: 750;
  }

  .answer {
    margin: 18px 0 12px;
    font-size: 17px;
    max-width: 62ch;
  }

  .scene {
    padding-left: 0;
  }

  .grades {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
    margin-top: 18px;
  }

  .grades button {
    display: grid;
    gap: 2px;
    justify-items: center;
    min-height: 72px;
  }

  .g {
    font-weight: 700;
  }

  .when {
    font-size: 12px;
    font-weight: 500;
    color: inherit;
    opacity: 0.75;
  }

  .grades kbd {
    font-size: 11px;
  }

  .note {
    margin-top: 16px;
  }

  @media (max-width: 560px) {
    .grades {
      grid-template-columns: repeat(2, 1fr);
    }
  }
</style>
