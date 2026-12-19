import { noteFields, phrasesToAnkiText, sendToAnki } from '../../src/core/storage/anki';
import type { SavedPhrase } from '../../src/core/storage/idb';

const phrase: SavedPhrase = {
  id: 1,
  phrase: 'Break a leg',
  cueText: "Okay, you're on in five. Break a leg!",
  explanation: 'Так желают **удачи** перед выступлением.',
  meaning: 'Ни пуха ни пера!',
  literal: 'Сломай ногу!',
  examples: ['Break a leg tonight! — Ни пуха ни пера сегодня!'],
  type: 'idiom',
  show: 'Maple Street S01E03',
  time: 75,
  createdAt: 0,
};

describe('Anki export', () => {
  it('builds note fields with the phrase marked in its line', () => {
    const f = noteFields(phrase);
    expect(f.Context).toBe("Okay, you're on in five. <b>Break a leg</b>!");
    expect(f.Explanation).toBe('Так желают <b>удачи</b> перед выступлением.');
    expect(f.Meaning).toBe('Ни пуха ни пера!');
    expect(f.Source).toBe('Maple Street S01E03 · 1:15');
    expect(noteFields({ ...phrase, phrase: '<x>' }).Phrase).toBe('&lt;x&gt;');
  });

  it('writes a file Anki imports by itself: deck, note type, HTML, tags', () => {
    const text = phrasesToAnkiText([phrase], 'дословно:');
    const lines = text.trim().split('\n');
    expect(lines.slice(0, 6)).toEqual([
      '#separator:tab',
      '#html:true',
      '#notetype:Basic',
      '#deck:WhatchaSay',
      '#columns:Front\tBack\tTags',
      '#tags column:3',
    ]);
    const [front, back, tags] = lines[6]!.split('\t');
    expect(front).toContain('Break a leg');
    expect(back).toContain('Ни пуха ни пера!');
    expect(back).toContain('дословно: Сломай ногу!');
    expect(tags).toBe('whatchasay idiom maple_street_s01e03');
  });

  it('sends through AnkiConnect once, creating the deck and note type and skipping duplicates', async () => {
    const calls: string[] = [];
    const invoke = vi.fn(async (action: string, params?: Record<string, unknown>) => {
      calls.push(action);
      if (action === 'requestPermission') return { permission: 'granted' };
      if (action === 'modelNames') return ['Basic'];
      if (action === 'canAddNotes') return (params!.notes as unknown[]).map((_, i) => i === 0);
      return null;
    });
    const r = await sendToAnki([phrase, { ...phrase, id: 2 }], 'дословно:', invoke);
    expect(r).toEqual({ added: 1, skipped: 1 });
    expect(calls).toEqual([
      'requestPermission',
      'createDeck',
      'modelNames',
      'createModel',
      'canAddNotes',
      'addNotes',
    ]);
    const added = invoke.mock.calls.find(([a]) => a === 'addNotes')![1] as { notes: unknown[] };
    expect(added.notes).toHaveLength(1);
  });
});
