import { exhaustedModels, markExhausted, withoutExhausted } from '../../src/core/ai/model-limits';

describe('model limits', () => {
  it('remembers a spent model until its quota resets', async () => {
    const now = 1_000_000;
    await markExhausted('gemini', 'gemini-3.8-flash', 60, now);
    expect(await exhaustedModels('gemini', now + 1000)).toEqual(new Set(['gemini-3.8-flash']));
    expect(await exhaustedModels('openai', now + 1000)).toEqual(new Set());
    expect(await exhaustedModels('gemini', now + 61_000)).toEqual(new Set());
  });

  it('moves spent models to the back without dropping them', () => {
    expect(withoutExhausted(['a', 'b', 'c'], new Set(['a']))).toEqual(['b', 'c', 'a']);
  });
});
