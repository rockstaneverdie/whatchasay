<script lang="ts">
  import { onMount } from 'svelte';
  import type { SavedPhrase } from '../../core/storage/idb';
  import { deletePhrase, listPhrases, phrasesToCsv } from '../../core/storage/phrases';
  import { ANKI_ORIGIN, AnkiError, phrasesToAnkiText, sendToAnki } from '../../core/storage/anki';
  import type { PageKey } from '../../i18n/pages';
  import Mascot from '../../ui/brand/Mascot.svelte';
  import { download } from './download';

  interface Props {
    t: (key: PageKey, params?: Record<string, string | number>) => string;
    typeLabel: (type: string) => string;
  }

  let { t, typeLabel }: Props = $props();

  let items = $state<SavedPhrase[]>([]);
  let query = $state('');

  const filtered = $derived.by(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((p) =>
      [p.phrase, p.cueText, p.explanation, p.show].some((s) => s.toLowerCase().includes(q)),
    );
  });

  onMount(() => {
    void listPhrases().then((p) => (items = p));
  });

  async function remove(id: number | undefined) {
    if (id === undefined) return;
    await deletePhrase(id);
    items = items.filter((p) => p.id !== id);
  }

  const ANKICONNECT = 'https://ankiweb.net/shared/info/2055492159';
  let ankiBusy = $state(false);
  let ankiNote = $state<{ ok: boolean; text: string; help?: boolean } | null>(null);

  /** One click to Anki desktop; the host permission prompt must be the first thing awaited. */
  async function toAnki() {
    ankiNote = null;
    const granted = await browser.permissions.request({ origins: [ANKI_ORIGIN] }).catch(() => false);
    if (!granted) {
      ankiNote = { ok: false, text: t('anki.noPermission') };
      return;
    }
    ankiBusy = true;
    try {
      const r = await sendToAnki($state.snapshot(filtered) as SavedPhrase[], t('anki.literal'));
      ankiNote = { ok: true, text: t('anki.sent', { added: r.added, skipped: r.skipped }) };
    } catch (e) {
      const code = e instanceof AnkiError ? e.code : 'failed';
      ankiNote = {
        ok: false,
        text:
          code === 'not-running'
            ? t('anki.notRunning')
            : code === 'denied'
              ? t('anki.denied')
              : t('anki.failed'),
        help: code === 'not-running',
      };
    } finally {
      ankiBusy = false;
    }
  }

  function exportAnkiFile() {
    download(
      `whatchasay-anki-${new Date().toISOString().slice(0, 10)}.txt`,
      phrasesToAnkiText($state.snapshot(filtered) as SavedPhrase[], t('anki.literal')),
      'text/plain',
    );
    ankiNote = { ok: true, text: t('anki.fileHint') };
  }

  function exportCsv() {
    download(
      `whatchasay-phrases-${new Date().toISOString().slice(0, 10)}.csv`,
      phrasesToCsv(filtered),
      'text/csv',
    );
  }

  const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
</script>

<section>
  <div class="bar">
    <input
      type="search"
      placeholder={t('opt.phrases.search')}
      aria-label={t('opt.phrases.search')}
      bind:value={query}
    />
  </div>

  {#if items.length > 0}
    <div class="anki">
      <strong>Anki</strong>
      <button type="button" class="mark" onclick={toAnki} disabled={filtered.length === 0 || ankiBusy}
        >{ankiBusy ? t('anki.sending') : t('anki.send', { n: filtered.length })}</button
      >
      <button type="button" onclick={exportAnkiFile} disabled={filtered.length === 0}>{t('anki.file')}</button
      >
      <button type="button" class="ghost small" onclick={exportCsv} disabled={filtered.length === 0}
        >CSV</button
      >
    </div>
    {#if ankiNote}
      <p class="note" class:err={!ankiNote.ok} role="status">
        {ankiNote.text}
        {#if ankiNote.help}<a href={ANKICONNECT} target="_blank" rel="noopener noreferrer">AnkiConnect ↗</a
          >{/if}
      </p>
    {/if}
  {/if}

  {#if items.length === 0}
    <div class="empty">
      <Mascot mood="curious" size={84} />
      <p class="muted">{t('opt.phrases.empty')}</p>
    </div>
  {:else}
    <ul>
      {#each filtered as p (p.id)}
        <li>
          <div class="head">
            <strong>{p.phrase}</strong>
            <span class="chip">{typeLabel(p.type)}</span>
            <span class="muted">{p.show} · {time(p.time)}</span>
            {#if p.pageUrl}
              <a class="scene" href={p.pageUrl} target="_blank" rel="noopener noreferrer"
                >▶ {t('rev.scene')}</a
              >
            {/if}
            <button type="button" class="del" onclick={() => remove(p.id)}>{t('opt.phrases.delete')}</button>
          </div>
          {#if p.meaning}<p class="meaning">
              «{p.meaning}»{#if p.literal}<span class="muted"> · {t('anki.literal')} «{p.literal}»</span>{/if}
            </p>{/if}
          {#if p.cueText !== p.phrase}<p class="cue">“{p.cueText}”</p>{/if}
          {#if p.explanation}<p>{p.explanation.replace(/\*\*/g, '')}</p>{/if}
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .empty {
    display: grid;
    justify-items: center;
    gap: 10px;
    padding: 24px 0;
    text-align: center;
  }

  .scene {
    font-size: 13px;
    font-weight: 600;
  }

  section {
    padding: 20px 24px;
    border: 1.5px solid var(--line);
    border-radius: var(--r-l);
    background: var(--surface);
  }

  .bar {
    display: flex;
    gap: 8px;
    margin-bottom: 12px;
  }

  .bar input {
    flex: 1;
  }

  .anki {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
  }

  .anki strong {
    margin-right: 4px;
  }

  .small {
    min-height: 36px;
    font-size: 13px;
  }

  .note {
    margin: 0 0 12px;
    font-size: 14px;
  }

  .meaning {
    font-weight: 700;
  }

  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  li {
    padding: 10px 0;
    border-top: 1px solid var(--line);
  }

  .head {
    display: flex;
    align-items: baseline;
    gap: 10px;
    flex-wrap: wrap;
  }

  .chip {
    padding: 1px 8px;
    border-radius: 5px;
    background: var(--mark);
    color: var(--on-mark);
    font-size: 12px;
    font-weight: 700;
  }

  .del {
    margin-left: auto;
    font-size: 13px;
  }

  p {
    margin: 4px 0 0;
  }

  .cue {
    color: var(--muted);
    font-style: italic;
  }
</style>
