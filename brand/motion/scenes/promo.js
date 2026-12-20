/*
 * promo — the ad. One visual rule: the raspberry highlight. It marks the phrase you select, the
 * phrase grows into the answer, the answer folds back into the real card, the Save button's colour
 * floods the frame and opens onto review and Anki; the AI logos pass around one line; the mascot's
 * brow curls into the "?" and becomes the logo.
 *
 *  0.0  select a phrase in a subtitle          6.2  answer folds into the card on the video
 *  1.15 video pauses, the line lifts            8.0  "Save it." → raspberry flood → "Review it."
 *  2.4  means / why / here unfold               10.5 "Send it to Anki."   12.4 your AI   14.0 logo
 */
(() => {
  const { el, seg, ease, bump, show, box, lerp, FilmPlate, Pointer, Keycap, Mascot } = window.M;
  const { Subs, Card } = window.UI;
  const L = 17;
  const PAUSE = 1.15;
  const VIDEO = PAUSE; // video time only advances before the pause in this film

  const LINE = "Hey, I'm not throwing in the towel just yet.";
  const PH = [3, 6]; // "throwing in the towel"
  const T = {
    en: {
      h1: "Select what you didn't catch.",
      rows: [
        ['Means', '«giving up»', 'big'],
        ['Why', "A boxer's corner throws in the towel to stop the fight.", ''],
        ['In this scene', "Theo isn't giving up on fixing the oven.", ''],
      ],
      card: {
        type: 'idiom',
        phrase: 'throwing in the towel',
        meaning: 'giving up',
        text: "A boxer's corner throws in the towel to stop the fight. Theo isn't giving up on fixing the oven.",
      },
      onVideo: 'Right on top of the video.',
      save: 'Save it.',
      review: 'Review it.',
      anki: 'Send it to Anki.',
      ai: 'Works with the AI you choose.',
      aiSub: 'A free Gemini key takes a minute.',
      tag: 'Free and open source · Chrome · Firefox',
      revLine: "Hey, I'm not throwing in the towel just yet.",
      revMeaning: '«giving up»',
      grades: [
        ['Forgot', '10 min'],
        ['Hard', '1 d'],
        ['Got it', '1 d'],
        ['Easy', '4 d'],
      ],
      send: 'Send to Anki (12)',
      sending: 'Sending…',
      sent: 'Done: 12 added, 0 already in the deck. Deck “WhatchaSay”.',
      list: [
        ['Idiom', 'throwing in the towel', '«giving up»'],
        ['Idiom', 'go the extra mile', '«do more than you have to»'],
        ['Slang', 'spill the tea', '«share the gossip»'],
      ],
      chip: 'Idiom',
      lang: 'In Russian or in simple English.',
      any: 'Watch anything, anywhere.',
    },
    ru: {
      h1: 'Выделите то, что не поняли.',
      rows: [
        ['Дословно', '«бросать полотенце»', ''],
        ['Значит', '«сдаваться»', 'big'],
        ['Почему', 'Как в боксе: полотенце на ринге — бой окончен.', ''],
      ],
      card: {
        type: 'idiom',
        phrase: 'throwing in the towel',
        literal: 'бросать полотенце',
        meaning: 'сдаваться',
        text: 'Как в боксе: полотенце на ринге — бой окончен. Тео ещё не сдаётся и починит печь.',
      },
      onVideo: 'Прямо поверх видео.',
      save: 'Сохраните.',
      review: 'Повторите.',
      anki: 'Отправьте в Anki.',
      ai: 'Работает с той нейросетью, что выберете.',
      aiSub: 'Бесплатный ключ Gemini — за минуту.',
      tag: 'Бесплатно и с открытым кодом · Chrome · Firefox',
      revLine: "Hey, I'm not throwing in the towel just yet.",
      revMeaning: '«сдаваться»',
      grades: [
        ['Не помню', '10 мин'],
        ['С трудом', '1 д'],
        ['Помню', '1 д'],
        ['Легко', '4 д'],
      ],
      send: 'Отправить в Anki (12)',
      sending: 'Отправляю…',
      sent: 'Готово: добавлено 12, уже были в колоде 0. Колода «WhatchaSay».',
      list: [
        ['Идиома', 'throwing in the towel', '«сдаваться»'],
        ['Идиома', 'go the extra mile', '«стараться сверх нужного»'],
        ['Сленг', 'spill the tea', '«выкладывать сплетни»'],
      ],
      chip: 'Идиома',
      lang: 'По-русски или на простом английском.',
      any: 'Смотрите что угодно и где угодно.',
    },
  };

  /*
   * The film (YouTube, 60 fps, scored) tells the same story slower, with three more chapters: the
   * card switching its explanation language; a real recording on Sintel showing what the AI is
   * given (the title, the line before) and how its answer uses it; subtitles on other films. Film
   * time F maps onto promo time t; the piano holds until the Save flood, which lands on the bass.
   */
  const FILM_L = 39.0;
  const LANG_A = 9.25; // language beat, promo frozen at t 7.85
  const LANG_B = 11.0;
  const CH_A = 11.0; // Sintel chapter: the click, then what it knows
  const SAVE_F = 21.24; // S pressed on the real card (promo t 8.02)
  const FLOOD_F = 22.0; // flood fills the frame (promo t 8.78) — the bass enters
  const MONT_A = 26.6; // "Watch anything, anywhere."
  const SHOT0 = 26.8;
  const AI_F = 30.5;
  const END_F = 32.0;
  function warp(F) {
    if (F < 5.2) return F;
    if (F < 6.0) return 5.2; // reading hold on the three answers
    if (F < 8.65) return F - 0.8;
    if (F < SAVE_F) return 7.85;
    if (F < FLOOD_F) return 8.02 + (F - SAVE_F);
    if (F < MONT_A) return 8.78 + ((F - FLOOD_F) * (12.35 - 8.78)) / (MONT_A - FLOOD_F);
    if (F < AI_F) return 12.35;
    if (F < END_F) return 12.35 + ((F - AI_F) * (14.05 - 12.35)) / (END_F - AI_F);
    return 14.05;
  }
  // Real recordings of the extension on open films (brand/motion/capture.mjs → .output/motion/rec).
  const REC = '../../.output/motion/rec';
  const REC_FILMS = ['tos', 'ed', 'sintel']; // montage shots 0, 1; the chapter is Sintel
  const CREDITS = {
    tos: 'Tears of Steel · © Blender Foundation · CC BY 3.0',
    sintel: 'Sintel · © Blender Foundation · CC BY 3.0',
    ed: 'Elephants Dream · Orange Open Movie Project · CC BY 2.5',
  };
  /*
   * The Sintel chapter, in stage pixels of the recorded card frame (card.jpg / 2). The AI got the
   * title "Sintel" and the line before, "I'm searching for someone."; its answer names Sintel and
   * "searching" (EN) or "ищет" and "в этой сказке" (RU). `from` marks the source, `to` the words.
   */
  const CTX = {
    en: {
      heads: [
        "It knows what you're watching.",
        'And what was said just before.',
        'So it explains this very scene.',
      ],
      title: { to: [430, 246, 468.5, 260] },
      before: { to: [487, 246, 551, 260] },
      save: [461, 309],
    },
    ru: {
      heads: [
        'Знает, что вы смотрите.',
        'И что прозвучало перед этим.',
        'Поэтому объясняет именно эту сцену.',
      ],
      title: { to: [467.5, 267.5, 565, 281] },
      before: { to: [430, 267.5, 462.5, 281] },
      save: [478, 309],
    },
  };
  const BEFORE_LINE = "I'm <b>searching</b> for someone.";
  // The review page in the film carries the Sintel phrase and two more from the real recordings.
  const FILM_PAGE = {
    en: {
      meta: 'Sintel · 0:03',
      line: 'Someone very dear? A <mark>kindred</mark> spirit?',
      meaning: '«A person who shares the same beliefs, feelings, or interests as you.»',
      list: [
        ['Idiom', 'kindred', '«A person who shares the same beliefs, feelings, or interests as you.»'],
        ['Slang', 'freaked', '«very scared or nervous»'],
        ['Idiom', 'clockwork', '«Happening regularly and without any problems.»'],
      ],
      send: 'Send to Anki (3)',
      sent: 'Done: 3 added, 0 already in the deck. Deck “WhatchaSay”.',
    },
    ru: {
      meta: 'Sintel · 0:03',
      line: 'Someone very dear? A <mark>kindred</mark> spirit?',
      meaning: '«родственная душа»',
      list: [
        ['Идиома', 'kindred', '«родственная душа»'],
        ['Сленг', 'freaked out', '«испуган, жутко боится»'],
        ['Идиома', 'clockwork', '«как часы, чётко и без сбоев»'],
      ],
      send: 'Отправить в Anki (3)',
      sent: 'Готово: добавлено 3, уже были в колоде 0. Колода «WhatchaSay».',
    },
  };
  const SHOT = 1.85;
  const MONT_STYLE = `
  .pr .mont{position:absolute;inset:0;background:#000}
  .pr .mont img{position:absolute;inset:0;width:960px;height:540px}
  .pr .mont .topfade{position:absolute;left:0;right:0;top:0;height:150px;background:linear-gradient(rgba(0,0,0,.72),rgba(0,0,0,0))}
  .pr .mont .month{position:absolute;left:0;right:0;top:40px;text-align:center;font-size:34px;font-weight:750;letter-spacing:-.01em;text-shadow:0 2px 12px rgba(0,0,0,.5)}
  .pr .mont .zoom{position:absolute;inset:0;transform-origin:0 0}
  .pr .mont .ctxmark{position:absolute;background:#ff3d71;mix-blend-mode:multiply;border-radius:3px}
  .pr .mont .focus{position:absolute;border-radius:18px;box-shadow:0 0 0 1400px rgba(5,4,6,.62)}
  .pr .mont .src{position:absolute;left:46px;color:#fff;white-space:nowrap}
  .pr .mont .src.title{top:176px;display:flex;align-items:center;gap:9px;padding:7px 16px 8px 12px;border-radius:999px;background:rgba(22,18,20,.9);border:1.5px solid rgba(255,255,255,.16);font-size:21px;font-weight:800}
  .pr .mont .src.title i{width:0;height:0;border-left:12px solid #ff3d71;border-top:7.5px solid transparent;border-bottom:7.5px solid transparent;margin-left:4px}
  .pr .mont .src.title b{color:#ff3d71}
  .pr .mont .src.before{top:300px;padding:3px 11px 5px;border-radius:7px;background:rgba(12,10,11,.72);font-size:21px;font-weight:750}
  .pr .mont .src.before b{color:#ff3d71;font-weight:750}
  .pr .mont .src.before small{display:block;font-size:11.5px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:rgba(255,255,255,.5);margin:2px 0 1px}
  .pr .mont .credit{position:absolute;left:14px;bottom:10px;font-size:10.5px;font-weight:600;color:rgba(255,255,255,.62)}
  `;

  const STYLE = `
  .pr .dim{position:absolute;inset:0;background:#0b0a0d}
  .pr .hl{position:absolute;left:0;right:0;top:54px;text-align:center;font-size:34px;font-weight:750;letter-spacing:-.01em;line-height:1.2;white-space:nowrap}
  .pr .hl.ink{color:#161214}
  .pr .rows{position:absolute;left:0;right:0;top:0}
  .pr .rw{position:absolute;left:0;right:0;text-align:center}
  .pr .rw .lb{display:block;font-size:12.5px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:#ff3d71;margin-bottom:2px}
  .pr .rw .tx{display:inline-block;font-size:22px;font-weight:650;color:rgba(255,255,255,.9);max-width:720px}
  .pr .rw.big .tx{font-size:42px;font-weight:800;color:#fff}
  .pr .fly{position:absolute;left:0;top:0;transform-origin:0 0;white-space:nowrap}
  .pr .flood{position:absolute;left:0;top:0;border-radius:50%;background:#ff3d71}
  .pr .page{position:absolute;inset:0;background:#f6f4f1;color:#161214;font:500 15px/1.5 Nunito,sans-serif}
  .pr .rc{position:absolute;left:150px;top:128px;width:660px;padding:22px 26px;border:1.5px solid #e6e1dc;border-radius:22px;background:#fff}
  .pr .rc .meta{display:flex;gap:10px;align-items:center;margin:0 0 10px;font-size:13.5px;color:#6b6468}
  .pr .chip2{padding:1px 8px;border-radius:5px;background:#eeebe6;font-size:12px;font-weight:700;color:#161214}
  .pr .rc .line{margin:0;font-size:25px;font-weight:650;line-height:1.35}
  .pr mark{padding:0 .12em;background:#ff3d71;color:#2b0512;border-radius:3px}
  .pr .rc .mn{margin:12px 0 0;font-size:21px;font-weight:750}
  .pr .grades{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:14px}
  .pr .b2{display:grid;justify-items:center;padding:8px 6px;border-radius:12px;border:1.5px solid #e6e1dc;background:#fff;font-weight:700;font-size:14.5px}
  .pr .b2 .w{font-size:12.5px;font-weight:600;opacity:.75}
  .pr .b2.mark{background:#ff3d71;border-color:#ff3d71;color:#2b0512}
  .pr .plist{position:absolute;left:150px;top:128px;width:660px}
  .pr .pbar{display:flex;gap:8px;margin-bottom:10px}
  .pr .pbtn{display:inline-flex;align-items:center;padding:9px 18px;border-radius:12px;background:#ff3d71;color:#2b0512;font-weight:800;font-size:14.5px}
  .pr .pnote{margin:0 0 10px;padding:8px 14px;border-radius:12px;background:rgba(255,61,113,.13);font-size:14px;font-weight:600}
  .pr .prow{padding:10px 18px;border:1.5px solid #e6e1dc;border-radius:16px;background:#fff;margin-bottom:8px}
  .pr .prow .ph{font-size:18px;font-weight:800}
  .pr .prow .mn2{font-size:14px;color:#6b6468}
  .pr .ai{position:absolute;inset:0;background:#0e0b0d}
  .pr .tile{position:absolute;left:0;top:0;width:76px;height:76px;margin:-38px 0 0 -38px;border-radius:20px;background:#fbfaf7;display:grid;place-items:center;box-shadow:0 6px 20px rgba(0,0,0,.35)}
  .pr .tile svg{width:40px;height:40px;color:#161214}
  .pr .aih{position:absolute;left:0;right:0;top:236px;text-align:center;font-size:34px;font-weight:750;letter-spacing:-.01em}
  .pr .ais{position:absolute;left:0;right:0;top:286px;text-align:center;font-size:17px;font-weight:600;color:rgba(255,255,255,.62)}
  .pr .end{position:absolute;inset:0;background:#0e0b0d}
  .pr .lock{position:absolute;color:#fff}
  .pr .lock svg{display:block;width:100%;height:auto}
  .pr .endface{position:absolute;left:0;top:0;color:#fff}
  .pr .tagl{position:absolute;left:0;right:0;top:336px;text-align:center;font-size:18px;font-weight:650;color:rgba(255,255,255,.66)}
  `;

  /** The recording on screen at film time F: { i: index in REC_FILMS, u: seconds into the shot }. */
  function recShot(F) {
    if (F >= CH_A && F < FLOOD_F) return { i: 2, u: F - CH_A };
    if (F >= SHOT0 && F < AI_F) {
      const i = Math.min(1, Math.floor((F - SHOT0) / SHOT));
      return { i, u: F - (SHOT0 + SHOT * i) };
    }
    return null;
  }

  function makePromo(FILM) {
    const s = {};
    return {
      duration: FILM ? FILM_L : L,
      build(stage, lang) {
        const t = T[lang];
        s.t = t;
        s.stage = stage;
        el('style', null, STYLE, stage);
        const pr = el('div', 'pr layer', null, stage);
        s.pr = pr;

        // --- film part ---
        const canvas = el('canvas', 'plate', null, pr);
        canvas.width = 1920;
        canvas.height = 1080;
        s.plate = new FilmPlate(canvas, { seed: 11, period: 6 });
        s.dim = el('div', 'dim', null, pr);
        s.subs = new Subs(pr, [LINE]);
        s.subs.set(0);
        s.ws = s.subs.rows[0].ws;
        s.phw = s.ws.slice(PH[0], PH[1] + 1);
        s.txt = s.subs.rows[0].txt;
        s.pause = el('div', 'pausemark', null, pr);
        // Phrase box at rest, in stage coordinates.
        const b0 = box(s.phw[0], stage);
        const b1 = box(s.phw[s.phw.length - 1], stage);
        s.phBox = {
          x: b0.x,
          y: b0.y,
          w: b1.x + b1.w - b0.x,
          h: b0.h,
          cx: (b0.x + b1.x + b1.w) / 2,
          cy: b0.cy,
        };
        const subsBox = box(s.subs.root, stage);
        s.subsBox = subsBox;
        // Transform origin at the phrase centre, in the subtitle block's own coordinates.
        s.subs.root.style.transformOrigin = `${s.phBox.cx - subsBox.x}px ${s.phBox.cy - subsBox.y}px`;
        s.LIFT = { x: 480, y: 168, k: 1.55 };
        // One raspberry box that grows word by word as the drag goes on, with the phrase redrawn
        // in the dark accent ink inside it (the selection colours of Line.svelte).
        const rr = s.subs.root.getBoundingClientRect();
        const pad = 3.6;
        s.wr = s.phw.map((w) => {
          const r = w.getBoundingClientRect();
          return { l: r.left - rr.left, r: r.right - rr.left, t: r.top - rr.top, h: r.height };
        });
        s.selbox = el(
          'div',
          'selbox',
          `<span>${s.phw.map((w) => w.textContent).join(' ')}</span>`,
          s.subs.root,
        );
        s.selbox.style.cssText = `position:absolute;left:${s.wr[0].l - pad}px;top:${s.wr[0].t}px;height:${s.wr[0].h}px;background:#ff3d71;border-radius:0.15em;overflow:hidden;`;
        s.selbox.firstChild.style.cssText = `position:absolute;left:${pad}px;top:0;padding:0.04em 0;line-height:normal;white-space:nowrap;color:#2b0512;`;
        s.selPad = pad;

        // Answer rows under the lifted phrase.
        s.rowsEl = el('div', 'rows', null, pr);
        const ys = [262, 350, 424];
        s.rows = t.rows.map(([lb, tx, cls], i) => {
          const r = el(
            'div',
            `rw ${cls}`,
            `<span class="lb">${lb}</span><span class="tx">${tx}</span>`,
            s.rowsEl,
          );
          r.style.top = `${ys[i] - (cls === 'big' ? 34 : 18)}px`;
          return r;
        });

        // The real card, above the phrase at its normal place.
        s.card = new Card(pr, lang, t.card);
        s.card.place(s.phBox);
        s.card.draw({ open: 1, done: 1 });
        s.cardBox = box(s.card.e, stage);
        s.slots = {
          meaning: box(s.card.meaning, stage),
          text: box(s.card.text, stage),
          literal: s.card.literal ? box(s.card.literal, stage) : null,
        };
        s.rowTx = s.rows.map((r) => box(r.querySelector('.tx'), stage));
        s.saveBox = box(s.card.save, stage);
        show(s.card.e, 0);
        if (FILM) {
          // The same card with the explanation in the other language (the interface language stays).
          const other = lang === 'en' ? 'ru' : 'en';
          s.card2 = new Card(pr, lang, T[other].card);
          s.card2.place(s.phBox);
          s.card2.draw({ open: 1, done: 1 });
          show(s.card2.e, 0);
        }

        s.hl = el('div', 'hl', '', pr);

        // --- flood and the light page ---
        s.flood = el('div', 'flood', null, pr);
        s.page = el('div', 'page', null, pr);
        const rc = el('div', 'rc', null, s.page);
        const fp = FILM ? FILM_PAGE[lang] : null;
        el(
          'p',
          'meta',
          `<span class="chip2">${t.chip}</span><span>${fp ? fp.meta : 'Maple Street · S01E03 · 0:18'}</span>`,
          rc,
        );
        el(
          'p',
          'line',
          fp ? fp.line : t.revLine.replace('throwing in the towel', '<mark>throwing in the towel</mark>'),
          rc,
        );
        el('p', 'mn', fp ? fp.meaning : t.revMeaning, rc);
        const gr = el('div', 'grades', null, rc);
        s.grades = t.grades.map(([g, w], i) =>
          el('span', `b2${i === 2 ? ' mark' : ''}`, `<span>${g}</span><span class="w">${w}</span>`, gr),
        );
        s.rc = rc;
        s.plist = el('div', 'plist', null, s.page);
        const bar = el('div', 'pbar', null, s.plist);
        s.sendText = fp ? fp.send : t.send;
        s.send = el('span', 'pbtn', s.sendText, bar);
        s.pnote = el('p', 'pnote', fp ? fp.sent : t.sent, s.plist);
        s.prows = (fp ? fp.list : t.list).map(([c, ph, mn]) =>
          el(
            'div',
            'prow',
            `<span class="chip2">${c}</span> <span class="ph">${ph}</span><div class="mn2">${mn}</div>`,
            s.plist,
          ),
        );
        s.pageHl = el('div', 'hl ink', '', s.page);
        s.goodBox = box(s.grades[2], stage);
        s.sendBox = box(s.send, stage);

        // --- film only: the montage of real recordings ---
        if (FILM) {
          el('style', null, MONT_STYLE, stage);
          s.lang = lang;
          s.mont = el('div', 'mont', null, pr);
          pr.insertBefore(s.mont, s.flood); // the Save flood grows over the recording
          s.zoom = el('div', 'zoom', null, s.mont);
          s.recImg = el('img', null, null, s.zoom);
          const c = CTX[lang];
          s.ctx = c;
          const mark = (r) => {
            const e = el('div', 'ctxmark', null, s.zoom);
            e.style.cssText += `left:${r[0] - 2}px;top:${r[1] - 1}px;width:${r[2] - r[0] + 4}px;height:${r[3] - r[1] + 2}px`;
            return e;
          };
          s.markTitle = mark(c.title.to);
          s.markBefore = mark(c.before.to);
          s.focus = el('div', 'focus', null, s.zoom);
          s.srcTitle = el('div', 'src title', '<i></i><b>Sintel</b>', s.mont);
          s.srcBefore = el(
            'div',
            'src before',
            `<small>${lang === 'ru' ? 'реплика перед этим' : 'the line before'}</small>${BEFORE_LINE}`,
            s.mont,
          );
          el('div', 'topfade', null, s.mont);
          s.montH = el('div', 'month', t.any, s.mont);
          s.credit = el('div', 'credit', '', s.mont);
          s.recMeta = REC_FILMS.map((id) => {
            const x = new XMLHttpRequest();
            x.open('GET', `${REC}/${lang}/${id}/meta.json`, false);
            x.send();
            return JSON.parse(x.responseText);
          });
        }

        // --- your AI ---
        s.ai = el('div', 'ai', null, pr);
        const ids = Object.keys(window.BRAND.logos);
        s.tiles = [];
        for (let row = 0; row < 2; row++) {
          for (let i = 0; i < 9; i++) {
            const id = ids[(i * 3 + row * 5) % ids.length];
            const e = el('div', 'tile', window.BRAND.logos[id], s.ai);
            s.tiles.push({ e, row, i });
          }
        }
        s.aih = el('div', 'aih', t.ai, s.ai);
        s.ais = el('div', 'ais', t.aiSub, s.ai);

        // --- the end: face → "?" → logo ---
        s.end = el('div', 'end', null, pr);
        s.lock = el('div', 'lock', window.LOGO_SVG('lk'), s.end);
        s.lock.querySelector('g').style.display = 'none';
        s.wordPath = s.lock.querySelector('path');
        const W = window.BRAND.WORDMARK;
        const b = W.baseline;
        const sc = (b * 1.25) / 64;
        const markX = W.width + 0.32 * b;
        const markY = b - 64 * sc - 0.04 * b;
        const minY = Math.min(0, markY);
        const vbW = Math.ceil(markX + 80 * sc);
        const vbH = Math.ceil(Math.max(W.height, markY + 64 * sc) - minY);
        const LW = 560;
        const k = LW / vbW;
        const LH = vbH * k;
        const left = 480 - LW / 2;
        const top = 262 - LH / 2;
        s.lock.style.left = `${left}px`;
        s.lock.style.top = `${top}px`;
        s.lock.style.width = `${LW}px`;
        s.wordRight = (W.width / vbW) * LW; // px where the word ends inside the lockup
        // Where the face sits in the finished logo (mascot viewBox 12 14 104 84 → logo units → px).
        s.faceEnd = {
          x: left + (markX + (12 - 24) * sc) * k,
          y: top + (markY + (14 - 22) * sc - minY) * k,
          w: 104 * sc * k,
        };
        s.faceBig = { w: 230, x: 480 - 115, y: 262 - (84 / 104) * 115 };
        s.face = new Mascot(s.end, { size: 100, color: '#fff' });
        s.face.svg.classList.add('endface');
        s.tagl = el('div', 'tagl', t.tag, s.end);

        s.pointer = new Pointer(pr);
        s.keyS = new Keycap(pr, 'S');
      },

      render(time) {
        const F = FILM ? Math.min(Math.max(time, 0), FILM_L) : ((time % L) + L) % L;
        const t = FILM ? warp(F) : F;
        let wait = null;
        const T2 = s.t;
        const vt = Math.min(t, VIDEO);
        s.plate.draw(vt);

        // ---------- 0 – 1.15: select the phrase ----------
        const ph = s.phBox;
        const dragK = seg(t, 0.38, 0.95);
        const nSel = t < 0.38 ? 0 : 1 + Math.min(3, Math.floor(dragK * 4));
        const keep = t < 8.6;
        const nShow = keep ? nSel : 0;
        s.selbox.style.display = nShow ? '' : 'none';
        if (nShow) s.selbox.style.width = `${s.wr[nShow - 1].r - s.wr[0].l + 2 * s.selPad}px`;
        const p = s.pointer.at(t, [
          [0, 720, 300],
          [0.02, ph.x + 4, ph.cy + 6, 0.36],
          [0.38, ph.x + ph.w - 4, ph.cy + 6, 0.57],
          [1.0, ph.x + ph.w + 140, ph.cy + 90, 0.5],
        ]);
        // Pointer only in the film part, and again on the page.
        let pVis = 1 - seg(t, 1.2, 1.45);
        let press = t > 0.36 && t < 0.97 ? 1 : 0;
        let px = p[0],
          py = p[1];

        // Pause mark on release.
        show(
          s.pause,
          bump(t, PAUSE, PAUSE + 0.55) * 0.9,
          `scale(${lerp(0.8, 1.05, seg(t, PAUSE, PAUSE + 0.55))})`,
        );

        // ---------- 1.6 – 2.3 lift / 6.2 – 7.0 return ----------
        const lift = ease.inOutQuint(seg(t, 1.55, 2.3)) * (1 - ease.inOutQuint(seg(t, 6.12, 6.62)));
        const others = 1 - ease.out(seg(t, 1.5, 1.85)) * (1 - ease.out(seg(t, 6.4, 6.7)));
        s.ws.forEach((w, i) => {
          if (i < PH[0] || i > PH[1]) w.style.opacity = String(others);
        });
        s.txt.style.background = `rgba(12,10,11,${0.6 * others})`;
        const dx = (s.LIFT.x - ph.cx) * lift;
        const dy = (s.LIFT.y - ph.cy) * lift;
        const k = lerp(1, s.LIFT.k, lift);
        s.subs.root.style.transform = `translateX(-50%) translate(${dx}px, ${dy}px) scale(${k})`;
        s.dim.style.opacity = String(0.78 * lift);
        show(s.subs.root, 1 - seg(t, 8.5, 8.6));

        // ---------- rows unfold 2.4 – 4.6, fly into the card 6.2 – 7.0 ----------
        const fold = ease.inOutQuint(seg(t, 6.12, 6.62));
        s.rows.forEach((r, i) => {
          const a = 2.45 + i * 0.95;
          const k1 = ease.outQuart(seg(t, a, a + 0.45));
          const lb = r.firstChild;
          const tx = r.lastChild;
          lb.style.opacity = String(seg(t, a - 0.05, a + 0.2) * (1 - seg(t, 6.1, 6.3)));
          lb.style.transform = `translateY(${(1 - k1) * 6}px)`;
          // Rack focus in: arrives near its place, sharpens.
          const blur = (1 - k1) * 6;
          // Fold: an answer with its own slot in the card (meaning, literal) travels into it; the
          // longer lines fold toward the card's paragraph and hand over to its own text.
          const big = r.classList.contains('big');
          const target = big ? s.slots.meaning : s.slots.literal && i === 0 ? s.slots.literal : null;
          const from = s.rowTx[i];
          let fx, fy, fs, fo;
          if (target) {
            const kk = target.h / from.h;
            fx = (target.x - from.x) * fold;
            fy = (target.y - from.y) * fold;
            fs = lerp(1, kk, fold);
            fo = 1 - seg(t, 6.6, 6.72);
          } else {
            const tb = s.slots.text;
            const kk = 0.42;
            // Scale about the row's own centre, moving that centre to the paragraph's centre.
            fs = lerp(1, kk, fold);
            fx = (tb.cx - from.cx) * fold + (from.w * (1 - fs)) / 2;
            fy = (tb.cy - from.cy + (i === 2 ? 8 : -8)) * fold + (from.h * (1 - fs)) / 2;
            fo = 1 - seg(t, 6.25, 6.5);
          }
          tx.style.transformOrigin = '0 0';
          tx.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : 'none';
          tx.style.opacity = String(k1 * fo);
          tx.style.transform = `translate(${fx + (1 - k1) * 14}px, ${fy}px) scale(${fs})`;
          r.style.visibility = t < a - 0.05 || t > 7 ? 'hidden' : 'visible';
        });

        // The card grows around the landing answer.
        const cOpen = seg(t, 6.4, 6.75);
        const cClose = seg(t, 8.45, 8.6);
        if (t >= 6.4 && t < 8.6) {
          s.card.draw({
            open: cOpen,
            done: 1,
            reveal: 1,
            stream: 1,
            saved: t >= 8.05,
            savePress: bump(t, 8.0, 8.2),
          });
          // Its own text fades in as the travelling answer arrives.
          const own = seg(t, 6.58, 6.72);
          [s.card.phrase, s.card.literal, s.card.meaning, s.card.text].forEach(
            (e) => e && (e.style.opacity = String(own)),
          );
          s.card.e.style.opacity = String(Math.min(1, cOpen * 1.6) * (1 - cClose));
        } else show(s.card.e, 0);
        if (FILM) {
          // Language beat: the explanation switches to the other language and back.
          const a = ease.out(seg(F, 9.55, 9.67)) * (1 - ease.out(seg(F, 10.45, 10.57)));
          if (a > 0) {
            s.card2.draw({ open: 1, done: 1 });
            s.card2.e.style.opacity = String(a);
            s.card2.e.style.transform = `translateY(${(1 - a) * 4}px)`;
            s.card.e.style.opacity = String(1 - a);
          } else show(s.card2.e, 0);
        }

        // ---------- headlines ----------
        const hlText = (txt, a, b, color = '#fff') => ({ txt, a, b, color });
        const film = FILM
          ? [hlText(T2.h1, 0.15, 2.3), hlText(T2.onVideo, 7.8, LANG_A), hlText(T2.lang, LANG_A, LANG_B)]
          : [hlText(T2.h1, 0.15, 1.5), hlText(T2.onVideo, 7.0, 7.85), hlText(T2.save, 7.85, 8.6)];
        const ht = FILM ? F : t;
        let cur = null;
        for (const h of film) if (ht >= h.a && ht < h.b) cur = h;
        if (cur) {
          s.hl.textContent = cur.txt;
          const kin = ease.outQuart(seg(ht, cur.a, cur.a + 0.35));
          const kout = seg(ht, cur.b - 0.12, cur.b);
          s.hl.style.opacity = String(kin * (1 - kout));
          s.hl.style.transform = `translateY(${(1 - kin) * 10}px)`;
          s.hl.style.filter = kin < 0.98 ? `blur(${((1 - kin) * 5).toFixed(2)}px)` : 'none';
        } else s.hl.style.opacity = '0';
        s.keyS.draw(FILM ? F : t, FILM ? SAVE_F : 8.02, { hold: 0.4 });

        // ---------- 8.45: raspberry flood from the Save button, cream page opens behind it ----------
        const sv = FILM ? s.realSave || s.saveBox : s.saveBox;
        const R = Math.hypot(Math.max(sv.cx, 960 - sv.cx), Math.max(sv.cy, 540 - sv.cy)) + 20;
        const fr = ease.in(seg(t, 8.45, 8.78)) * R;
        const cr = ease.outQuart(seg(t, 8.95, 9.45)) * R;
        const inPage = t >= 8.95 && t < 12.35;
        const floodOn = t >= 8.45 && t < 9.45;
        s.flood.style.display = floodOn ? '' : 'none';
        s.flood.style.width = s.flood.style.height = `${2 * fr}px`;
        s.flood.style.transform = `translate(${sv.cx - fr}px, ${sv.cy - fr}px)`;
        s.page.style.display = inPage ? '' : 'none';
        s.page.style.clipPath = t < 9.45 ? `circle(${cr}px at ${sv.cx}px ${sv.cy}px)` : 'none';

        if (inPage) {
          // Review: grade "Got it", the card leaves, the phrase list slides in with the Anki button.
          const out = ease.inOut(seg(t, 10.3, 10.6));
          show(s.rc, 1 - out, `translateX(${-out * 110}px)`);
          s.grades[2].style.transform = `scale(${1 - bump(t, 10.08, 10.24) * 0.05})`;
          const inn = seg(t, 10.4, 10.95);
          show(s.plist, inn > 0 ? 1 : 0);
          s.prows.forEach((r, i) => {
            const kk2 = ease.outQuart(seg(t, 10.45 + i * 0.07, 10.9 + i * 0.07));
            r.style.transform = `translateX(${(1 - kk2) * 700}px)`;
          });
          const bk = ease.outQuart(seg(t, 10.4, 10.8));
          s.send.parentElement.style.transform = `translateX(${(1 - bk) * 700}px)`;
          s.send.textContent = t >= 11.3 && t < 11.62 ? T2.sending : s.sendText;
          s.send.style.transform = `scale(${1 - bump(t, 11.2, 11.36) * 0.06})`;
          s.pnote.style.display = t >= 11.62 ? '' : 'none';
          s.pnote.style.opacity = String(ease.out(seg(t, 11.62, 11.85)));
          // Exit: the bands leave upward at speed just before the cut.
          const ex = ease.in(seg(t, 12.1, 12.35));
          s.plist.style.transform = `translateY(${-ex * 420}px)`;

          const ph2 = [hlText(T2.review, 9.25, 10.55), hlText(T2.anki, 10.55, 12.35)];
          let c2 = null;
          for (const h of ph2) if (t >= h.a && t < h.b) c2 = h;
          if (c2) {
            s.pageHl.textContent = c2.txt;
            const kin = ease.outQuart(seg(t, c2.a, c2.a + 0.3));
            s.pageHl.style.opacity = String(kin);
            s.pageHl.style.transform = `translateY(${(1 - kin) * 8 - ex * 420}px)`;
          }
          // Pointer on the page.
          const g = s.goodBox,
            sb = s.sendBox;
          const pp = s.pointer.at(t, [
            [9.2, 860, 500],
            [9.35, g.cx, g.cy + 6, 0.6],
            [10.35, sb.cx, sb.cy + 4, 0.7],
            [11.5, 860, 500, 0.6],
          ]);
          px = pp[0];
          py = pp[1];
          pVis = seg(t, 9.2, 9.35) * (1 - seg(t, 11.7, 11.95));
          press = bump(t, 10.06, 10.22) + bump(t, 11.18, 11.34);
        }
        let help = t < 1.2 && t > 0.02;
        const shot = FILM ? recShot(F) : null;
        if (shot && shot.u < 1.3) {
          const u = shot.u;
          const w = s.recMeta[shot.i].word;
          const cx = w.x + w.w / 2;
          const cy = w.y + w.h / 2;
          const k = ease.inOut(seg(u, 0.12, 0.62));
          px = lerp(cx + 170, cx, k);
          py = lerp(cy + 110, cy + 4, k);
          pVis = seg(u, 0.04, 0.14) * (1 - seg(u, 1.0, 1.15));
          press = bump(u, 0.64, 0.78);
          help = u > 0.55 && u < 1.0;
        }
        s.pointer.draw(px, py, { o: pVis, press, help });

        // ---------- 12.35: your AI — logos pass around one protected line ----------
        if (FILM) {
          const chap = F >= CH_A && F < FLOOD_F;
          const mont = F >= MONT_A && F < AI_F;
          s.mont.style.display = chap || mont ? '' : 'none';
          if (chap || mont) {
            let src = '';
            if (shot) {
              const m = s.recMeta[shot.i];
              const u = shot.u;
              const name =
                u < 0.75
                  ? `play_${String(Math.min(17, Math.floor(u * 24))).padStart(2, '0')}.jpg`
                  : u < 0.95
                    ? 'think.jpg'
                    : 'card.jpg';
              src = `${REC}/${s.lang}/${m.film}/${name}`;
              s.credit.textContent = CREDITS[m.film];
            }
            if (s.recImg.dataset.src !== src) {
              s.recImg.dataset.src = src;
              if (src) {
                s.recImg.src = src;
                wait = s.recImg.decode().catch(() => {});
              }
            }
            s.recImg.style.visibility = src ? 'visible' : 'hidden';
            s.credit.style.visibility = src ? 'visible' : 'hidden';

            // Headlines: the chapter's three, then "Save it."; the montage line.
            const heads = chap
              ? [
                  [s.ctx.heads[0], 12.3, 15.0],
                  [s.ctx.heads[1], 15.0, 17.6],
                  [s.ctx.heads[2], 17.6, 20.4],
                  [T2.save, 20.4, 21.9],
                ]
              : [[T2.any, MONT_A + 0.05, AI_F]];
            let hc = null;
            for (const h of heads) if (F >= h[1] && F < h[2]) hc = h;
            if (hc) {
              if (s.montH.textContent !== hc[0]) s.montH.textContent = hc[0];
              const hk = ease.outQuart(seg(F, hc[1], hc[1] + 0.4));
              s.montH.style.opacity = String(hk * (1 - seg(F, hc[2] - 0.18, hc[2])));
              s.montH.style.transform = `translateY(${(1 - hk) * 8}px)`;
              s.montH.style.filter = hk < 0.98 ? `blur(${((1 - hk) * 4).toFixed(2)}px)` : 'none';
            } else s.montH.style.opacity = '0';

            // What it knows: the source appears, then the words of the answer that came from it.
            const out3 = 1 - ease.out(seg(F, 17.6, 17.95));
            const inT = ease.outQuart(seg(F, 12.75, 13.2));
            const inB = ease.outQuart(seg(F, 15.35, 15.8));
            show(s.srcTitle, chap ? inT * out3 : 0, `translateX(${(1 - inT) * -16}px)`);
            show(s.srcBefore, chap ? inB * out3 : 0, `translateX(${(1 - inB) * -16}px)`);
            const mT = chap ? ease.out(seg(F, 13.55, 13.9)) : 0;
            const mB = chap ? ease.out(seg(F, 16.15, 16.5)) : 0;
            s.markTitle.style.opacity = String(mT);
            s.markBefore.style.opacity = String(mB);
            s.markTitle.style.clipPath = `inset(0 ${(1 - mT) * 100}% 0 0)`;
            s.markBefore.style.clipPath = `inset(0 ${(1 - mB) * 100}% 0 0)`;
            // "So it explains this very scene": the frame closes in on the card, the rest dims.
            const m3 = s.recMeta[2].card;
            // Camera: in to read the card (12.2), closer for the last line (17.65), out before Save.
            const kout = ease.inOut(seg(F, 20.25, 20.85));
            const k1 = chap ? ease.inOut(seg(F, 12.2, 12.9)) * (1 - kout) : 0;
            const zk = chap ? ease.inOut(seg(F, 17.65, 18.45)) * (1 - kout) : 0;
            const Z = 1 + 0.3 * k1 + 0.2 * zk;
            const zc = [m3.x + m3.w / 2, m3.y + m3.h / 2];
            const P = [lerp(zc[0], 606, k1), lerp(zc[1], 292 + 14 * zk, k1)];
            s.zoom.style.transform = `translate(${P[0] - zc[0] * Z}px, ${P[1] - zc[1] * Z}px) scale(${Z})`;
            Object.assign(s.focus.style, {
              left: `${m3.x}px`,
              top: `${m3.y}px`,
              width: `${m3.w}px`,
              height: `${m3.h}px`,
              opacity: String(zk),
            });
            s.realSave = { cx: s.ctx.save[0], cy: s.ctx.save[1] };
          }
        }
        const aiOn = t >= 12.35 && t < 14.05 && (!FILM || F >= AI_F);
        s.ai.style.display = aiOn ? '' : 'none';
        if (aiOn) {
          const u = t - 12.35;
          s.tiles.forEach(({ e, row, i }) => {
            const speed = row === 0 ? 260 : -190;
            const spacing = 118;
            const x0 = row === 0 ? 1040 : -80;
            let x =
              x0 -
              (row === 0 ? 1 : -1) * (i * spacing) -
              speed * u * (1 + 0.6 * ease.in(seg(t, 13.6, 14.05)));
            const y = row === 0 ? 128 : 420;
            const sc2 = row === 0 ? 1 : 0.86;
            e.style.transform = `translate(${x}px, ${y}px) scale(${sc2})`;
          });
          const ak = ease.outQuart(seg(t, 12.45, 12.8));
          s.aih.style.opacity = String(ak * (1 - seg(t, 13.85, 14.0)));
          s.aih.style.transform = `translateY(${(1 - ak) * 8}px)`;
          s.ais.style.opacity = String(ease.out(seg(t, 12.8, 13.1)) * (1 - seg(t, 13.85, 14.0)));
        }

        // ---------- 14.0: the face, the "?", the logo ----------
        const endOn = FILM ? F >= END_F : t >= 14.0;
        s.end.style.display = endOn ? '' : 'none';
        if (endOn) {
          // Film: the face looks left, right — lost — then straight into the lens, and the brow
          // curls into the "?". The promo GIF keeps its short version.
          const e = FILM ? F - END_F : t - 14.0;
          const K = FILM
            ? {
                pose: [
                  [0, 'idle'],
                  [0.5, 'think', 0.3],
                  [2.0, 'idle', 0.3],
                  [3.0, 'curious', 0.5],
                ],
                blink: [1.85, 2.6],
                move: 4.0,
              }
            : {
                pose: [
                  [0, 'idle'],
                  [0.85, 'curious', 0.5],
                ],
                blink: [0.45],
                move: 1.3,
              };
          const pose = s.face.poseAt(e, K.pose, K.blink);
          let look = [0, 0];
          if (FILM) {
            const l1 = ease.inOut(seg(e, 0.5, 0.68));
            const l2 = ease.inOut(seg(e, 1.25, 1.45));
            const l3 = ease.inOut(seg(e, 2.0, 2.22));
            look = [lerp(lerp(lerp(0, -10, l1), 10, l2), 0, l3), lerp(lerp(0, 1.5, l1), -1, l2) * (1 - l3)];
          }
          s.face.draw(pose, look);
          const appear = ease.pop(seg(e, 0, 0.4));
          const push = FILM ? ease.outQuart(seg(e, 2.0, 2.5)) : 0;
          const m = ease.outQuart(seg(e, K.move, K.move + 0.5));
          const fb = s.faceBig,
            fe = s.faceEnd;
          const big = (FILM ? 300 : fb.w) * (1 + 0.08 * push);
          const w = lerp(big, fe.w, m) * lerp(0.7, 1, appear);
          const cx = 480 + look[0] * 4 * (1 - m);
          const x = lerp(cx - w / 2, fe.x, m);
          const y = lerp(262 - (w * (84 / 104)) / 2, fe.y, m);
          s.face.svg.style.width = `${w}px`;
          s.face.svg.style.transform = `translate(${x}px, ${y}px) rotate(${look[0] * 0.6 * (1 - m)}deg)`;
          s.face.svg.style.opacity = String(seg(e, 0, 0.15));
          // The word arrives from the left as the face moves into place.
          const wk = ease.inOut(seg(e, K.move + 0.12, K.move + 0.7));
          s.lock.style.clipPath = `inset(-10% ${(1 - wk) * 100}% -10% 0)`;
          s.lock.style.transform = `translateX(${(1 - wk) * -24}px)`;
          const tk = ease.out(seg(e, K.move + 0.6, K.move + 0.95));
          s.tagl.style.opacity = String(tk);
          s.tagl.style.transform = `translateY(${(1 - tk) * 6}px)`;
        }
        return wait;
      },
    };
  }
  window.SCENES = window.SCENES || {};
  window.SCENES.promo = makePromo(false);
  window.SCENES.film = makePromo(true);
})();
