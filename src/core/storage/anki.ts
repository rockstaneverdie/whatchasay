import type { SavedPhrase } from './idb';

/**
 * Anki export, two ways:
 * - a text file Anki imports by itself (File → Import): its header lines pick the deck, the note
 *   type (Basic), HTML and tags, so nothing has to be mapped by hand;
 * - AnkiConnect (the add-on that lets other apps talk to Anki desktop): one click adds the phrases
 *   to a "WhatchaSay" deck with a note type of its own, skipping ones already there.
 */

export const ANKI_DECK = 'WhatchaSay';
export const ANKI_MODEL = 'WhatchaSay';
export const ANKI_URL = 'http://127.0.0.1:8765';
/** AnkiConnect listens here; the extension asks for this host when the user first sends. */
export const ANKI_ORIGIN = 'http://127.0.0.1/*';

const FIELDS = ['Phrase', 'Meaning', 'Literal', 'Explanation', 'Context', 'Examples', 'Source'] as const;
type Field = (typeof FIELDS)[number];

const esc = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

/** `**bold**` from the model becomes <b>. */
const rich = (s: string) => esc(s).replace(/\*\*([^*]+?)\*\*/g, '<b>$1</b>');

function clock(t: number): string {
  const s = Math.max(0, Math.floor(t));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** The line the phrase came from, with the phrase in bold. */
function context(p: SavedPhrase): string {
  const line = esc(p.cueText);
  const phrase = esc(p.phrase);
  if (!p.cueText || p.cueText === p.phrase) return '';
  const at = line.toLowerCase().indexOf(phrase.toLowerCase());
  return at < 0
    ? line
    : `${line.slice(0, at)}<b>${line.slice(at, at + phrase.length)}</b>${line.slice(at + phrase.length)}`;
}

/** The note's fields as HTML. */
export function noteFields(p: SavedPhrase): Record<Field, string> {
  return {
    Phrase: esc(p.phrase),
    Meaning: p.meaning ? esc(p.meaning) : '',
    Literal: p.literal ? esc(p.literal) : '',
    Explanation: rich(p.explanation),
    Context: context(p),
    Examples: (p.examples ?? []).map((e) => `<div>${esc(e)}</div>`).join(''),
    Source: esc([p.show, clock(p.time)].filter(Boolean).join(' · ')),
  };
}

function tagsFor(p: SavedPhrase): string[] {
  const show = p.show
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return ['whatchasay', p.type, ...(show ? [show] : [])];
}

/** Inline styles, because the Basic note type carries no stylesheet of ours. */
const S = {
  phrase: 'font-size:1.5em;font-weight:800',
  context: 'margin-top:.6em;color:#6b6468;font-size:.95em',
  meaning: 'font-size:1.35em;font-weight:750',
  literal: 'margin-top:.2em;color:#6b6468;font-size:.9em',
  expl: 'margin-top:.7em;line-height:1.45',
  examples: 'margin-top:.7em;color:#6b6468;font-size:.9em;line-height:1.5',
  source: 'margin-top:.9em;color:#9a9396;font-size:.8em',
};

function front(f: Record<Field, string>): string {
  return `<div style="${S.phrase}">${f.Phrase}</div>${f.Context ? `<div style="${S.context}">${f.Context}</div>` : ''}`;
}

function back(f: Record<Field, string>, literalLabel: string): string {
  return [
    f.Meaning ? `<div style="${S.meaning}">${f.Meaning}</div>` : '',
    f.Literal ? `<div style="${S.literal}">${literalLabel} ${f.Literal}</div>` : '',
    f.Explanation ? `<div style="${S.expl}">${f.Explanation}</div>` : '',
    f.Examples ? `<div style="${S.examples}">${f.Examples}</div>` : '',
    f.Source ? `<div style="${S.source}">${f.Source}</div>` : '',
  ].join('');
}

/** Tabs and newlines would break the row; HTML <br> keeps the line breaks. */
const cell = (s: string) => s.replace(/\t/g, ' ').replace(/\r?\n/g, '<br>');

/**
 * A file for Anki's File → Import (Anki 2.1.55+ reads the header lines): Basic notes in the
 * WhatchaSay deck, the front is the phrase in its line, the back is the meaning, the word-for-word
 * translation, the explanation and examples, tagged with the show and the type.
 */
export function phrasesToAnkiText(items: SavedPhrase[], literalLabel: string): string {
  const lines = [
    '#separator:tab',
    '#html:true',
    '#notetype:Basic',
    `#deck:${ANKI_DECK}`,
    '#columns:Front\tBack\tTags',
    '#tags column:3',
  ];
  for (const p of items) {
    const f = noteFields(p);
    lines.push([cell(front(f)), cell(back(f, literalLabel)), tagsFor(p).join(' ')].join('\t'));
  }
  return lines.join('\n') + '\n';
}

// ------------------------------------------------------------------ AnkiConnect

export class AnkiError extends Error {
  constructor(
    readonly code: 'not-running' | 'denied' | 'failed',
    message: string,
  ) {
    super(message);
  }
}

type Invoke = (action: string, params?: Record<string, unknown>) => Promise<unknown>;

export function ankiInvoker(doFetch: typeof fetch = fetch, url = ANKI_URL): Invoke {
  return async (action, params = {}) => {
    let res: Response;
    try {
      res = await doFetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action, version: 6, params }),
      });
    } catch (e) {
      throw new AnkiError('not-running', e instanceof Error ? e.message : String(e));
    }
    if (!res.ok) throw new AnkiError(res.status === 403 ? 'denied' : 'failed', `HTTP ${res.status}`);
    const body = (await res.json()) as { result: unknown; error: string | null };
    if (body.error) throw new AnkiError('failed', body.error);
    return body.result;
  };
}

const CSS = `.card { font-family: Nunito, system-ui, sans-serif; font-size: 20px; line-height: 1.4;
  color: #161214; background: #fbfaf7; text-align: left; padding: 8px 4px; }
.nightMode.card, .night_mode .card { color: #f4f3ef; background: #1b1719; }
.phrase { font-size: 1.5em; font-weight: 800; }
.context { margin-top: .6em; opacity: .7; }
.context b { color: #c8174b; }
.nightMode .context b { color: #ff6b93; }
hr#answer { border: 0; border-top: 1px solid rgba(127,127,127,.3); margin: 1em 0; }
.meaning { font-size: 1.35em; font-weight: 750; }
.literal { margin-top: .2em; opacity: .65; font-size: .9em; }
.expl { margin-top: .7em; line-height: 1.45; }
.examples { margin-top: .7em; opacity: .75; font-size: .9em; }
.source { margin-top: .9em; opacity: .5; font-size: .8em; }`;

function template(literalLabel: string) {
  const qfmt =
    '<div class="phrase">{{Phrase}}</div>{{#Context}}<div class="context">{{Context}}</div>{{/Context}}';
  const afmt =
    '{{FrontSide}}<hr id="answer">' +
    '{{#Meaning}}<div class="meaning">{{Meaning}}</div>{{/Meaning}}' +
    `{{#Literal}}<div class="literal">${esc(literalLabel)} {{Literal}}</div>{{/Literal}}` +
    '{{#Explanation}}<div class="expl">{{Explanation}}</div>{{/Explanation}}' +
    '{{#Examples}}<div class="examples">{{Examples}}</div>{{/Examples}}' +
    '<div class="source">{{Source}}</div>';
  return { Name: 'Phrase → meaning', Front: qfmt, Back: afmt };
}

/**
 * Adds the phrases to Anki desktop through AnkiConnect. The first time, Anki shows a dialog asking
 * whether WhatchaSay may connect. Phrases already in the deck (same phrase) are skipped.
 */
export async function sendToAnki(
  items: SavedPhrase[],
  literalLabel: string,
  invoke: Invoke = ankiInvoker(),
): Promise<{ added: number; skipped: number }> {
  const perm = (await invoke('requestPermission')) as { permission?: string } | null;
  if (perm && perm.permission && perm.permission !== 'granted')
    throw new AnkiError('denied', 'denied in Anki');
  await invoke('createDeck', { deck: ANKI_DECK });
  const models = (await invoke('modelNames')) as string[];
  if (!models.includes(ANKI_MODEL)) {
    await invoke('createModel', {
      modelName: ANKI_MODEL,
      inOrderFields: [...FIELDS],
      css: CSS,
      isCloze: false,
      cardTemplates: [template(literalLabel)],
    });
  }
  const notes = items.map((p) => ({
    deckName: ANKI_DECK,
    modelName: ANKI_MODEL,
    fields: noteFields(p),
    tags: tagsFor(p),
    options: { allowDuplicate: false, duplicateScope: 'deck' },
  }));
  if (notes.length === 0) return { added: 0, skipped: 0 };
  const can = (await invoke('canAddNotes', { notes })) as boolean[];
  const fresh = notes.filter((_, i) => can[i]);
  if (fresh.length) await invoke('addNotes', { notes: fresh });
  return { added: fresh.length, skipped: notes.length - fresh.length };
}
