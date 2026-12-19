import { EXPLAIN_TYPES, type Confidence, type ExplainResult, type ExplainType } from './types';

const CONFIDENCES: readonly Confidence[] = ['high', 'medium', 'low'];

/**
 * The explanation part of an answer: streamed text up to the first `@@`, then meta lines that are
 * never shown. Also drops a copied `<explanation: …>` wrapper.
 */
class BodyParser {
  private text = '';
  private held = '';
  private meta = '';
  private inMeta = false;
  /** The start of the answer, until we know whether it copies the template's `<explanation: …>`. */
  private head = '';
  private started = false;
  /** The answer opened with `<`, so a `>` just before the meta lines closes it. */
  private bracketed = false;

  /** Feeds a chunk; returns the newly visible text (may be empty). */
  push(chunk: string): string {
    if (this.inMeta) {
      this.meta += chunk;
      return '';
    }
    if (!this.started) {
      // Small models sometimes echo the format line literally: `<explanation: text>`.
      this.head += chunk;
      const lead = this.head.trimStart();
      if (
        lead.length < 14 &&
        !lead.includes('@@') &&
        '<explanation:'.startsWith(lead.toLowerCase().slice(0, 13))
      )
        return '';
      this.started = true;
      const m = /^\s*<\s*(?:explanation\s*:)?\s*/i.exec(this.head);
      if (m && m[0].includes('<')) this.bracketed = true;
      chunk = this.head.slice(m ? m[0].length : 0);
      this.head = '';
    }
    const pending = this.held + chunk;
    this.held = '';
    const at = pending.indexOf('@@');
    if (at >= 0) {
      this.inMeta = true;
      this.meta = pending.slice(at);
      const before = pending.slice(0, at);
      return this.emit(this.bracketed ? before.replace(/>\s*$/, '') : before);
    }
    // A closing '>' may come just before the meta lines; hold it until we know.
    if (this.bracketed) {
      const m = />\s*@?$/.exec(pending);
      if (m) {
        this.held = m[0];
        return this.emit(pending.slice(0, m.index));
      }
    }
    // A lone trailing '@' may be the first half of '@@'.
    if (pending.endsWith('@')) {
      this.held = '@';
      return this.emit(pending.slice(0, -1));
    }
    return this.emit(pending);
  }

  private emit(s: string): string {
    this.text += s;
    return s;
  }

  /** The explanation text and the raw meta that followed it. */
  finish(): { text: string; meta: string } {
    if (!this.started) this.text += this.head;
    if (!this.inMeta) this.text += this.bracketed ? this.held.replace(/^>\s*/, '') : this.held;
    this.held = '';
    return { text: this.text.trim(), meta: this.meta };
  }
}

/** The quick answer shown before the explanation: word for word, and what it really means here. */
export interface HeadFields {
  literal?: string;
  meaning?: string;
}

const unquote = (v: string) =>
  v
    .trim()
    .replace(/^["'«“„‘]+|["'»”’]+$/g, '')
    .trim();

/** Letters only, for telling whether two translations say the same thing. */
const bare = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/**
 * "-", or a word-for-word line that the meaning already contains ("Закрой дверь" next to "Закрой
 * дверь, пожалуйста"), means there is no separate word-for-word translation worth showing.
 */
function headFields(literal: string | undefined, meaning: string | undefined): HeadFields {
  const m = meaning ? unquote(meaning) : '';
  let l = literal ? unquote(literal) : '';
  const bl = bare(l);
  const bm = bare(m);
  if (!bl || /^n\/?a$/i.test(l) || bm.includes(bl) || bl.includes(bm)) l = '';
  return { ...(l ? { literal: l } : {}), ...(m ? { meaning: m } : {}) };
}

/**
 * TZ 8.3 (prompt v6): an answer is `@@LITERAL:` and `@@MEANING:` lines, then the explanation text,
 * then meta lines (`@@TYPE`, `@@CONFIDENCE`, `@@EXPR`, `@@EXAMPLE`). The two leading lines are
 * reported as soon as each is complete, so the card shows the translation before the explanation
 * streams in. An answer without them (older prompts, a model that ignores the format) is all text.
 */
export class ResponseParser {
  private readonly body = new BodyParser();
  private inHead = true;
  private headBuf = '';
  private readonly head = new Map<string, string>();
  private changed = false;

  /** Feeds a chunk; returns the newly visible explanation text (may be empty). */
  push(chunk: string): string {
    if (!this.inHead) return this.body.push(chunk);
    this.headBuf += chunk;
    for (;;) {
      const lead = this.headBuf.replace(/^\s+/, '');
      if (!lead) return '';
      if (lead === '@') {
        this.headBuf = lead;
        return '';
      }
      if (!lead.startsWith('@@')) return this.toBody(lead);
      const nl = lead.indexOf('\n');
      if (nl < 0) {
        this.headBuf = lead;
        return '';
      }
      const line = lead.slice(0, nl).trim();
      const m = /^@@\s*([A-Z_]+)\s*:\s*(.*)$/i.exec(line);
      const key = m?.[1]?.toUpperCase();
      if (key === 'LITERAL' || key === 'MEANING') {
        this.head.set(key, m![2]!);
        this.changed = true;
        this.headBuf = lead.slice(nl + 1);
        continue;
      }
      // Any other meta line before text: the answer has no explanation (a simple word).
      return this.toBody(lead);
    }
  }

  private toBody(rest: string): string {
    this.inHead = false;
    this.headBuf = '';
    return this.body.push(rest);
  }

  /** The translation lines that arrived since the last call, or null. */
  takeFields(): HeadFields | null {
    if (!this.changed) return null;
    this.changed = false;
    return headFields(this.head.get('LITERAL'), this.head.get('MEANING'));
  }

  finish(): ExplainResult {
    if (this.inHead && this.headBuf.trim()) {
      const rest = `${this.headBuf}\n`;
      this.headBuf = '';
      this.push(rest);
      if (this.inHead) this.inHead = false;
    }
    const { text, meta } = this.body.finish();
    const fields = new Map<string, string>();
    for (const m of meta.matchAll(/@@\s*([A-Z_]+)\s*:\s*([^\n@]*)/gi)) {
      fields.set(m[1]!.toUpperCase(), m[2]!.trim());
    }
    const examples = [...meta.matchAll(/@@\s*EXAMPLE\s*:\s*([^\n]*)/gi)]
      .map((m) => m[1]!.trim())
      .filter(Boolean)
      .slice(0, 3);
    const rawType = (fields.get('TYPE') ?? '').toLowerCase().split(/[\s|,]/)[0] ?? '';
    const rawConf = (fields.get('CONFIDENCE') ?? '').toLowerCase().split(/[\s|,]/)[0] ?? '';
    const expr = fields
      .get('EXPR')
      ?.replace(/^["'“‘]+|["'”’]+$/g, '')
      .trim();
    // The model may put the translation lines at the end instead; take them from there too.
    const quick = headFields(
      this.head.get('LITERAL') ?? fields.get('LITERAL'),
      this.head.get('MEANING') ?? fields.get('MEANING'),
    );
    return {
      text,
      type: (EXPLAIN_TYPES as readonly string[]).includes(rawType) ? (rawType as ExplainType) : 'other',
      confidence: (CONFIDENCES as readonly string[]).includes(rawConf) ? (rawConf as Confidence) : 'medium',
      ...(expr && expr.toLowerCase() !== 'none' ? { expr } : {}),
      ...quick,
      ...(examples.length ? { examples } : {}),
    };
  }
}

/** NFR-4: the only markup we render — `**bold**` — as plain segments. */
export function splitBold(text: string): { text: string; bold: boolean }[] {
  const out: { text: string; bold: boolean }[] = [];
  const re = /\*\*([^*]+?)\*\*/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > last) out.push({ text: text.slice(last, m.index), bold: false });
    out.push({ text: m[1]!, bold: true });
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), bold: false });
  return out;
}
