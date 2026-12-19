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
    },
  };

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

  const s = {};
  window.SCENES = window.SCENES || {};
  window.SCENES.promo = {
    duration: L,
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
      s.phBox = { x: b0.x, y: b0.y, w: b1.x + b1.w - b0.x, h: b0.h, cx: (b0.x + b1.x + b1.w) / 2, cy: b0.cy };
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

      s.hl = el('div', 'hl', '', pr);

      // --- flood and the light page ---
      s.flood = el('div', 'flood', null, pr);
      s.page = el('div', 'page', null, pr);
      const rc = el('div', 'rc', null, s.page);
      el('p', 'meta', `<span class="chip2">${t.chip}</span><span>Maple Street · S01E03 · 0:18</span>`, rc);
      el('p', 'line', t.revLine.replace('throwing in the towel', '<mark>throwing in the towel</mark>'), rc);
      el('p', 'mn', t.revMeaning, rc);
      const gr = el('div', 'grades', null, rc);
      s.grades = t.grades.map(([g, w], i) =>
        el('span', `b2${i === 2 ? ' mark' : ''}`, `<span>${g}</span><span class="w">${w}</span>`, gr),
      );
      s.rc = rc;
      s.plist = el('div', 'plist', null, s.page);
      const bar = el('div', 'pbar', null, s.plist);
      s.send = el('span', 'pbtn', t.send, bar);
      s.pnote = el('p', 'pnote', t.sent, s.plist);
      s.prows = t.list.map(([c, ph, mn]) =>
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
      const t = ((time % L) + L) % L;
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

      // ---------- headlines ----------
      const hlText = (txt, a, b, color = '#fff') => ({ txt, a, b, color });
      const film = [hlText(T2.h1, 0.15, 1.5), hlText(T2.onVideo, 7.0, 7.85), hlText(T2.save, 7.85, 8.6)];
      let cur = null;
      for (const h of film) if (t >= h.a && t < h.b) cur = h;
      if (cur) {
        s.hl.textContent = cur.txt;
        const kin = ease.outQuart(seg(t, cur.a, cur.a + 0.35));
        const kout = seg(t, cur.b - 0.12, cur.b);
        s.hl.style.opacity = String(kin * (1 - kout));
        s.hl.style.transform = `translateY(${(1 - kin) * 10}px)`;
        s.hl.style.filter = kin < 0.98 ? `blur(${((1 - kin) * 5).toFixed(2)}px)` : 'none';
      } else s.hl.style.opacity = '0';
      s.keyS.draw(t, 8.02, { hold: 0.4 });

      // ---------- 8.45: raspberry flood from the Save button, cream page opens behind it ----------
      const sv = s.saveBox;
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
        s.send.textContent = t >= 11.3 && t < 11.62 ? T2.sending : T2.send;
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
      s.pointer.draw(px, py, { o: pVis, press, help: t < 1.2 && t > 0.02 });

      // ---------- 12.35: your AI — logos pass around one protected line ----------
      const aiOn = t >= 12.35 && t < 14.05;
      s.ai.style.display = aiOn ? '' : 'none';
      if (aiOn) {
        const u = t - 12.35;
        s.tiles.forEach(({ e, row, i }) => {
          const speed = row === 0 ? 260 : -190;
          const spacing = 118;
          const x0 = row === 0 ? 1040 : -80;
          let x =
            x0 - (row === 0 ? 1 : -1) * (i * spacing) - speed * u * (1 + 0.6 * ease.in(seg(t, 13.6, 14.05)));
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
      const endOn = t >= 14.0;
      s.end.style.display = endOn ? '' : 'none';
      if (endOn) {
        const pose = s.face.poseAt(
          t,
          [
            [0, 'idle'],
            [14.85, 'curious', 0.5],
          ],
          [14.45],
        );
        s.face.draw(pose);
        const appear = ease.pop(seg(t, 14.0, 14.4));
        const m = ease.outQuart(seg(t, 15.3, 15.8));
        const fb = s.faceBig,
          fe = s.faceEnd;
        const w = lerp(fb.w, fe.w, m) * lerp(0.7, 1, appear);
        const x = lerp(fb.x + ((fb.w - w * 1) / 2) * (1 - m), fe.x, m);
        const y = lerp(fb.y + (((fb.w - w) * (84 / 104)) / 2) * (1 - m), fe.y, m);
        s.face.svg.style.width = `${w}px`;
        s.face.svg.style.transform = `translate(${x}px, ${y}px)`;
        s.face.svg.style.opacity = String(seg(t, 14.0, 14.15));
        // The word arrives from the left as the face moves into place.
        const wk = ease.inOut(seg(t, 15.42, 16.0));
        s.lock.style.clipPath = `inset(-10% ${(1 - wk) * 100}% -10% 0)`;
        s.lock.style.transform = `translateX(${(1 - wk) * -24}px)`;
        s.tagl.style.opacity = String(ease.out(seg(t, 15.9, 16.25)));
        s.tagl.style.transform = `translateY(${(1 - ease.out(seg(t, 15.9, 16.25))) * 6}px)`;
      }
    },
  };
})();
