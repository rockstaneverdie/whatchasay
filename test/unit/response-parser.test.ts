import { describe, expect, it } from 'vitest';
import { ResponseParser, splitBold } from '../../src/core/ai/response-parser';

const ANSWER =
  'Here **back to square one** means they are starting over after a failure.\n' +
  '@@TYPE: idiom\n@@CONFIDENCE: high\n@@EXPR: back to square one\n';

function feed(chunks: string[]) {
  const p = new ResponseParser();
  const visible = chunks.map((c) => p.push(c)).join('');
  return { visible, result: p.finish() };
}

describe('ResponseParser', () => {
  it('streams text and hides meta lines, whatever the chunking', () => {
    for (let size = 1; size <= ANSWER.length; size += 3) {
      const chunks: string[] = [];
      for (let i = 0; i < ANSWER.length; i += size) chunks.push(ANSWER.slice(i, i + size));
      const { visible, result } = feed(chunks);
      expect(visible).not.toContain('@');
      expect(visible.trim()).toBe(result.text);
      expect(result).toEqual({
        text: 'Here **back to square one** means they are starting over after a failure.',
        type: 'idiom',
        confidence: 'high',
        expr: 'back to square one',
      });
    }
  });

  it('drops a copied <explanation: …> wrapper, whatever the chunking', () => {
    const raw =
      '<explanation: Слово **cheapskate** означает «скряга».>\n@@TYPE: slang\n@@CONFIDENCE: high\n@@EXPR: cheapskate';
    for (let size = 1; size <= raw.length; size += 2) {
      const chunks: string[] = [];
      for (let i = 0; i < raw.length; i += size) chunks.push(raw.slice(i, i + size));
      const { visible, result } = feed(chunks);
      expect(visible).not.toMatch(/[<>]/);
      expect(result.text).toBe('Слово **cheapskate** означает «скряга».');
      expect(result.expr).toBe('cheapskate');
    }
  });

  it('keeps a > that is part of the text when the answer was not wrapped', () => {
    expect(feed(['a > b\n@@TYPE: other']).result.text).toBe('a > b');
  });

  it('reads the translation lines first and reports them before the explanation, whatever the chunking', () => {
    const raw =
      '@@LITERAL: «Сломай ногу!»\n@@MEANING: «Ни пуха ни пера!»\nТак желают удачи.\n@@TYPE: idiom\n@@CONFIDENCE: high\n@@EXPR: Break a leg\n';
    for (let size = 1; size <= raw.length; size += 3) {
      const p = new ResponseParser();
      let visible = '';
      let fields: ReturnType<ResponseParser['takeFields']> = null;
      let fieldsBeforeText = false;
      for (let i = 0; i < raw.length; i += size) {
        // The service emits the fields before the text of the same push.
        const v = p.push(raw.slice(i, i + size));
        const f = p.takeFields();
        if (f) {
          fields = f;
          if (f.meaning && !visible) fieldsBeforeText = true;
        }
        visible += v;
      }
      const r = p.finish();
      expect(visible).toBe('Так желают удачи.\n');
      expect(fields).toEqual({ literal: 'Сломай ногу!', meaning: 'Ни пуха ни пера!' });
      expect(fieldsBeforeText).toBe(true);
      expect(r).toEqual({
        text: 'Так желают удачи.',
        type: 'idiom',
        confidence: 'high',
        expr: 'Break a leg',
        literal: 'Сломай ногу!',
        meaning: 'Ни пуха ни пера!',
      });
    }
  });

  it('drops a word-for-word line that adds nothing and allows no explanation for simple words', () => {
    const r = feed([
      '@@LITERAL: -\n@@MEANING: дверь\n@@TYPE: literal\n@@CONFIDENCE: high\n@@EXPR: door',
    ]).result;
    expect(r).toEqual({ text: '', type: 'literal', confidence: 'high', expr: 'door', meaning: 'дверь' });
  });

  it('collects examples in detailed answers', () => {
    const r = feed([
      '@@LITERAL: -\n@@MEANING: ни пуха\nТекст.\n@@TYPE: idiom\n@@EXAMPLE: Break a leg! — Ни пуха!\n@@EXAMPLE: You will break a leg. — Всё получится.\n',
    ]).result;
    expect(r.examples).toEqual(['Break a leg! — Ни пуха!', 'You will break a leg. — Всё получится.']);
  });

  it('defaults to other/medium without meta', () => {
    const { result } = feed(['Just ', 'text.']);
    expect(result).toEqual({ text: 'Just text.', type: 'other', confidence: 'medium' });
  });

  it('maps invalid TYPE to other and invalid CONFIDENCE to medium', () => {
    const { result } = feed(['x\n@@TYPE: pun\n@@CONFIDENCE: very']);
    expect(result.type).toBe('other');
    expect(result.confidence).toBe('medium');
  });

  it('accepts meta that starts mid-line and odd spacing/case', () => {
    const { visible, result } = feed([
      'A joke about bread. @@type :  wordplay\n@@ confidence: LOW\n@@EXPR: "knead"',
    ]);
    expect(visible).toBe('A joke about bread. ');
    expect(result).toMatchObject({ type: 'wordplay', confidence: 'low', expr: 'knead' });
  });

  it('keeps a single @ that is not meta', () => {
    const { visible, result } = feed(['email me @', ' home']);
    expect(visible).toBe('email me @ home');
    expect(result.text).toBe('email me @ home');
  });

  it('drops EXPR "none"', () => {
    expect(feed(['ok\n@@TYPE: literal\n@@EXPR: none']).result.expr).toBeUndefined();
  });
});

describe('splitBold', () => {
  it('splits **bold** segments and leaves unmatched markers as text', () => {
    expect(splitBold('a **b** c **d')).toEqual([
      { text: 'a ', bold: false },
      { text: 'b', bold: true },
      { text: ' c **d', bold: false },
    ]);
  });

  it('never produces markup from the input', () => {
    const segs = splitBold('<img src=x onerror=alert(1)> **<b>x</b>**');
    expect(segs.map((s) => s.text).join('')).toContain('<img');
  });
});
