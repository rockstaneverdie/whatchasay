/*
 * The overlay pieces, rebuilt from the extension's markup and styles (src/ui/*.svelte) so the GIFs
 * show the real look: bottom subtitles, the explanation card, a toast and the corner launcher.
 */
(() => {
  const { el, show, ease, seg, lerp, box, words, Mascot } = window.M;

  const TEXT = {
    en: {
      thinking: 'Thinking…',
      literal: 'word for word:',
      save: 'Save',
      more: 'More',
      hint: 'Space — keep watching',
      saved: 'Phrase saved',
      space: 'Space',
      type: { idiom: 'Idiom', slang: 'Slang', wordplay: 'Wordplay', reference: 'Reference' },
    },
    ru: {
      thinking: 'Думаю…',
      literal: 'дословно:',
      save: 'В словарь',
      more: 'Подробнее',
      hint: 'Пробел — смотреть дальше',
      saved: 'Фраза сохранена',
      space: 'Пробел',
      type: { idiom: 'Идиома', slang: 'Сленг', wordplay: 'Игра слов', reference: 'Отсылка' },
    },
  };

  /** Bottom subtitles: one line box at a time; returns the word spans of the shown line. */
  class Subs {
    constructor(stage, lines) {
      this.root = el('div', 'subs', null, stage);
      this.rows = lines.map((text) => {
        const row = el('div', 'row', null, this.root);
        const txt = el('span', 'txt', null, row);
        const ws = words(txt, text);
        row.style.display = 'none';
        return { row, txt, ws, text };
      });
      this.current = -1;
    }
    set(i) {
      if (i === this.current) return;
      this.rows.forEach((r, k) => (r.row.style.display = k === i ? 'block' : 'none'));
      this.current = i;
    }
    word(i, w) {
      return this.rows[i].ws[w];
    }
  }

  /**
   * The explanation card. `data`: { type, phrase, literal?, meaning, text }. States are driven by
   * draw(): loading → content (with text streaming word by word) → done (actions shown).
   */
  class Card {
    constructor(stage, lang, data) {
      const T = TEXT[lang];
      this.T = T;
      this.e = el('div', 'card', null, stage);
      this.tail = el('span', 'tail', null, this.e);
      const head = el('div', 'head', null, this.e);
      this.chipLoad = el('span', 'chip ghost', T.thinking, head);
      this.chip = el('span', 'chip', T.type[data.type], head);
      el('span', 'spacer', null, head);
      this.dots = el('span', 'dots', '<span></span><span></span><span></span>', head);
      el('span', 'x', '×', head);
      this.skel = el('div', 'skeleton', '<span></span><span></span><span class="short"></span>', this.e);
      this.body = el('div', 'body', null, this.e);
      const quick = el('div', 'quick', null, this.body);
      this.phrase = el('span', 'phrase', data.phrase, quick);
      this.literal = data.literal
        ? el('span', 'literal', `<b>${T.literal}</b> «${data.literal}»`, quick)
        : null;
      this.meaning = el('span', 'meaning', `«${data.meaning}»`, quick);
      this.text = el('p', 'text', null, this.body);
      this.tw = words(this.text, data.text, 'tw');
      this.caret = el('span', 'caret', null, this.text);
      this.actions = el('div', 'actions', null, this.e);
      this.save = el('span', 'btn save', `★ ${T.save}`, this.actions);
      el('span', 'btn', T.more, this.actions);
      el('span', 'btn icon', '↻', this.actions);
      el('span', 'spacer', null, this.actions);
      el('span', 'btn icon', '⋯', this.actions);
      this.hint = el('div', 'hint', T.hint, this.e);
    }
    /** Places the card above a word box (stage coordinates), clamped into the frame. */
    place(word, stageW = 960, stageH = 540) {
      // Anchored by its bottom edge, so the card grows upwards as the answer arrives.
      const w = 360;
      const left = Math.max(12, Math.min(stageW - w - 12, word.cx - w / 2));
      this.e.style.left = `${left}px`;
      this.e.style.top = 'auto';
      this.e.style.bottom = `${stageH - word.y + 14}px`;
      this.tail.style.left = `${word.cx - left - 7}px`;
      this.e.style.transformOrigin = `${word.cx - left}px calc(100% + 10px)`;
    }
    /**
     * k: { open 0..1, loading bool, reveal 0..1 (quick lines), stream 0..1 (words), done 0..1,
     * saved bool, savePress 0..1, close 0..1 }
     */
    draw({
      open = 1,
      loading = false,
      reveal = 1,
      stream = 1,
      done = 1,
      saved = false,
      savePress = 0,
      shimmer = 0,
    }) {
      const o = ease.out(Math.min(1, open * 1.6));
      const s = lerp(0.9, 1, ease.pop(open));
      show(this.e, o, `scale(${s})`);
      this.chipLoad.style.display = loading ? '' : 'none';
      this.chip.style.display = loading ? 'none' : '';
      this.dots.style.visibility = loading ? 'hidden' : 'visible';
      this.skel.style.display = loading ? '' : 'none';
      this.body.style.display = loading ? 'none' : '';
      this.actions.style.display = done > 0 ? '' : 'none';
      this.skel
        .querySelectorAll('span')
        .forEach((s2) => (s2.style.backgroundPosition = `${-200 * shimmer}% 0`));
      if (!loading) {
        const parts = [this.phrase, this.literal, this.meaning].filter(Boolean);
        parts.forEach((p, i) => {
          const k = ease.out(seg(reveal, i / (parts.length + 1), (i + 2) / (parts.length + 1)));
          show(p, k, `translateY(${(1 - k) * 4}px)`);
        });
        const n = Math.round(stream * this.tw.length);
        this.tw.forEach((w, i) => (w.style.display = i < n ? '' : 'none'));
        this.caret.style.display = stream > 0 && stream < 1 ? '' : 'none';
        show(this.actions, ease.out(done));
        this.save.innerHTML = `${saved ? '✓' : '★'} ${this.T.save}`;
        this.save.style.transform = `scale(${1 + savePress * 0.12})`;
      }
    }
  }

  class Toast {
    constructor(stage, text) {
      this.e = el('div', 'toast', text, stage);
    }
    draw(t, at, until) {
      const k = ease.out(seg(t, at, at + 0.25)) * (1 - ease.out(seg(t, until, until + 0.25)));
      show(this.e, k, `translate(-50%, ${(1 - k) * -10}px)`);
    }
  }

  class Launcher {
    constructor(stage) {
      this.e = el('div', 'launcher', null, stage);
      this.m = new Mascot(this.e, { size: 30, color: '#fff' });
    }
  }

  window.UI = { TEXT, Subs, Card, Toast, Launcher, box };
})();
