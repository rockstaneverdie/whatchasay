/*
 * review — saved phrases come back: recall, show the answer, grade it, next one; then "My phrases"
 * sends everything to Anki in one click. Rebuilt from src/entrypoints/options/{Review,Phrases,App}.svelte
 * in the light page theme. Loops on the sidebar switching back to Review.
 */
(() => {
  const { el, seg, ease, bump, show, box, Mascot, Pointer, lerp } = window.M;
  const L = 10;

  const T = {
    en: {
      nav: ['AI', 'Review', 'My phrases', 'Settings'],
      review: 'Review',
      phrases: 'My phrases',
      stats: (d, l, n) => `Reviewed today: ${d} · left: ${l} · in your phrasebook: ${n}`,
      q: (p) => `What does “${p}” mean in this scene? Recall it, then show the answer.`,
      show: 'Show answer',
      scene: 'Back to the scene',
      grades: [
        ['Forgot', '10 min'],
        ['Hard', '1 d'],
        ['Got it', '1 d'],
        ['Easy', '4 d'],
      ],
      literal: null,
      answer:
        "A boxer's corner throws a towel into the ring to stop the fight. Theo isn't giving up on the oven yet.",
      meaning: 'giving up',
      count: 'In your phrasebook: 12',
      search: 'Search',
      send: (n) => `Send to Anki (${n})`,
      sending: 'Sending…',
      file: 'Download a file for Anki',
      sent: 'Done: 12 added, 0 already in the deck. Deck “WhatchaSay”.',
      del: 'Delete',
      lit: 'word for word:',
      list: [
        ['Idiom', 'throwing in the towel', 'giving up', null, 'Maple Street · S01E03 · 0:18'],
        ['Idiom', 'go the extra mile', 'do more than you have to', null, 'Maple Street · S01E04 · 12:40'],
        ['Slang', 'spill the tea', 'share the gossip', null, 'Maple Street · S01E04 · 21:05'],
      ],
    },
    ru: {
      nav: ['Нейросеть', 'Повторение', 'Мои фразы', 'Настройки'],
      review: 'Повторение',
      phrases: 'Мои фразы',
      stats: (d, l, n) => `Сегодня повторено: ${d} · осталось: ${l} · всего в словаре: ${n}`,
      q: (p) => `Что значит «${p}» в этой сцене? Вспомните, потом откройте ответ.`,
      show: 'Показать ответ',
      scene: 'К сцене',
      grades: [
        ['Не помню', '10 мин'],
        ['С трудом', '1 д'],
        ['Помню', '1 д'],
        ['Легко', '4 д'],
      ],
      literal: 'бросать полотенце',
      answer: 'Как в боксе: полотенце на ринге — бой окончен. Тео ещё не сдаётся и починит печь.',
      meaning: 'сдаваться',
      count: 'В словаре: 12',
      search: 'Поиск',
      send: (n) => `Отправить в Anki (${n})`,
      sending: 'Отправляю…',
      file: 'Скачать файл для Anki',
      sent: 'Готово: добавлено 12, уже были в колоде 0. Колода «WhatchaSay».',
      del: 'Удалить',
      lit: 'дословно:',
      list: [
        ['Идиома', 'throwing in the towel', 'сдаваться', 'бросать полотенце', 'Maple Street · S01E03 · 0:18'],
        [
          'Идиома',
          'go the extra mile',
          'стараться сверх нужного',
          'пройти лишнюю милю',
          'Maple Street · S01E04 · 12:40',
        ],
        ['Сленг', 'spill the tea', 'выкладывать сплетни', 'пролить чай', 'Maple Street · S01E04 · 21:05'],
      ],
    },
  };

  const STYLE = `
  .pg{position:absolute;inset:0;background:#f6f4f1;color:#161214;font:500 15px/1.5 Nunito,sans-serif;
    --surface:#fff;--sunken:#eeebe6;--muted:#6b6468;--line:#e6e1dc;--accent:#ff3d71;--on-accent:#2b0512;--accent-text:#c8174b}
  .pg aside{position:absolute;left:26px;top:26px;width:176px}
  .pg .logo{height:26px;margin:4px 0 22px 8px;display:block;color:#161214}
  .pg nav{position:relative;display:grid;gap:4px}
  .pg nav a{position:relative;z-index:1;padding:7px 12px;border-radius:10px;color:var(--muted);font-weight:600}
  .pg nav a.on{color:#161214}
  .pg .pill{position:absolute;left:0;width:100%;height:38px;border-radius:10px;background:#fff;border-left:2.5px solid #161214;box-shadow:0 1px 2px rgba(0,0,0,.04)}
  .pg main{position:absolute;left:232px;top:26px;width:700px;height:500px}
  .pg header{display:grid;grid-template-columns:auto 1fr;column-gap:16px;align-items:center;margin-bottom:16px;height:62px}
  .pg header .face{grid-row:span 2;width:58px;color:#161214}
  .pg h1{margin:0;font-size:27px;line-height:1.15;letter-spacing:-.01em;font-weight:800}
  .pg .muted{color:var(--muted)}
  .pg header p{margin:0;font-size:13.5px}
  .pg .view{position:absolute;left:0;top:78px;width:700px}
  .pg .rcard{position:absolute;left:0;top:0;width:700px;padding:22px 26px;border:1.5px solid var(--line);border-radius:22px;background:#fff}
  .pg .meta{display:flex;gap:10px;align-items:center;margin:0 0 12px;font-size:13.5px}
  .pg .chip{padding:1px 8px;border-radius:5px;background:var(--sunken);font-size:12px;font-weight:700}
  .pg .line{margin:0;font-size:25px;font-weight:650;line-height:1.35;letter-spacing:-.01em}
  .pg mark{padding:0 .12em;background:var(--accent);color:var(--on-accent);border-radius:3px}
  .pg .q{margin:14px 0 14px;color:var(--muted);font-size:14.5px}
  .pg .b{display:inline-flex;align-items:center;gap:10px;padding:9px 18px;border-radius:12px;border:1.5px solid var(--line);background:#fff;font-weight:700;font-size:14.5px;color:#161214}
  .pg .b.primary{background:#161214;border-color:#161214;color:#fff}
  .pg .b.mark{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
  .pg kbd{font:800 11px/1 Nunito,sans-serif;padding:3px 6px;border-radius:6px;border:1.5px solid currentColor}
  .pg .meaning{margin:14px 0 0;font-size:21px;font-weight:750}
  .pg .lit{margin:0;font-size:13.5px}
  .pg .answer{margin:8px 0 6px;font-size:15.5px;max-width:62ch}
  .pg .scene{font-weight:700;font-size:14px;color:#161214}
  .pg .grades{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:12px}
  .pg .grades .b{display:grid;gap:0;justify-items:center;padding:8px 6px;min-height:62px}
  .pg .grades .when{font-size:12.5px;font-weight:600;opacity:.75}
  .pg .bar{display:flex;gap:8px;align-items:center;margin-bottom:12px}
  .pg .search{flex:1;height:38px;border:1.5px solid var(--line);border-radius:12px;background:#fff;padding:8px 12px;color:var(--muted);font-size:14px}
  .pg .note{margin:-2px 0 12px;padding:9px 14px;border-radius:12px;background:var(--accent-soft,rgba(255,61,113,.13));font-size:14px;font-weight:600}
  .pg .row{padding:12px 18px;border:1.5px solid var(--line);border-radius:16px;background:#fff;margin-bottom:8px}
  .pg .row .head{display:flex;gap:10px;align-items:center;font-size:13px}
  .pg .row .ph{font-size:18px;font-weight:800;margin:2px 0 0}
  .pg .row .mn{margin:0;font-size:14px}
  .pg .row .sc{margin-left:auto;font-weight:700;color:#161214}
  `;

  const s = {};
  window.SCENES = window.SCENES || {};
  window.SCENES.review = {
    duration: L,
    build(stage, lang) {
      const t = T[lang];
      s.t = t;
      el('style', null, STYLE, stage);
      const pg = el('div', 'pg', null, stage);
      const aside = el('aside', null, null, pg);
      aside.innerHTML = window.LOGO_SVG('logo');
      const nav = el('nav', null, null, aside);
      s.pill = el('div', 'pill', null, nav);
      s.nav = t.nav.map((n) => el('a', null, n, nav));
      const main = el('main', null, null, pg);
      const header = el('header', null, null, main);
      const faceBox = el('div', 'face', null, header);
      s.face = new Mascot(faceBox, { size: 58, color: '#161214' });
      s.h1 = el('h1', null, t.review, header);
      s.stats = el('p', 'muted', '', header);

      // Review view: two cards, the second slides in after grading.
      s.rv = el('div', 'view', null, main);
      const card = (phrase, line, show, meta) => {
        const c = el('article', 'rcard', null, s.rv);
        el('p', 'meta', `<span class="chip">${t.list[0][0]}</span><span class="muted">${meta}</span>`, c);
        el('p', 'line', line.replace(phrase, `<mark>${phrase}</mark>`), c);
        const qa = el('div', 'qa', null, c);
        const q = el('div', null, null, qa);
        el('p', 'q', t.q(phrase), q);
        const btn = el('span', 'b primary', `${t.show} <kbd>Space</kbd>`, q);
        return { c, q, btn, qa };
      };
      s.c1 = card(
        'throwing in the towel',
        "Hey, I'm not throwing in the towel just yet.",
        true,
        'Maple Street · S01E03 · 0:18',
      );
      const a = el('div', null, null, s.c1.qa);
      el('p', 'meaning', `«${t.meaning}»`, a);
      if (t.literal) el('p', 'lit muted', `${t.lit} «${t.literal}»`, a);
      el('p', 'answer', t.answer, a);
      el('span', 'scene', `▶ ${t.scene}`, a);
      const gr = el('div', 'grades', null, a);
      s.grades = t.grades.map(([g, w], i) =>
        el('span', `b${i === 2 ? ' mark' : ''}`, `<span>${g}</span><span class="when">${w}</span>`, gr),
      );
      s.ans = a;
      s.c2 = card(
        'go the extra mile',
        'She really wanted to go the extra mile for him.',
        true,
        'Maple Street · S01E04 · 12:40',
      );

      // Phrases view.
      s.pv = el('div', 'view', null, main);
      const bar = el('div', 'bar', null, s.pv);
      el('span', 'search', t.search, bar);
      s.send = el('span', 'b mark', t.send(12), bar);
      el('span', 'b', t.file, bar);
      s.note = el('p', 'note', t.sent, s.pv);
      s.rows = t.list.map(([type, ph, mn, lit, meta]) => {
        const r = el('div', 'row', null, s.pv);
        el(
          'div',
          'head',
          `<span class="chip">${type}</span><span class="muted">${meta}</span><span class="sc">▶ ${t.scene}</span>`,
          r,
        );
        el('p', 'ph', ph, r);
        el('p', 'mn', `«${mn}»${lit ? `<span class="muted"> · ${t.lit} «${lit}»</span>` : ''}`, r);
        return r;
      });

      s.pointer = new Pointer(stage);
      s.stage = stage;
      s.navY = s.nav.map((n) => n.offsetTop);
      s.btn1 = box(s.c1.btn, stage);
      s.ans.style.display = '';
      s.c1.q.style.display = 'none';
      s.good = box(s.grades[2], stage);
      s.sendBox = box(s.send, stage);
      s.navBox = s.nav.map((n) => box(n, stage));
    },
    render(time) {
      const t = ((time % L) + L) % L;
      const T2 = s.t;
      // Sidebar: Review until 5.3, My phrases until 9.55, then back (the loop point).
      const toPhr = ease.inOut(seg(t, 5.3, 5.65));
      const back = ease.inOut(seg(t, 9.6, 9.95));
      const navK = toPhr * (1 - back);
      s.pill.style.top = `${lerp(s.navY[1], s.navY[2], navK)}px`;
      s.nav.forEach((n, i) => n.classList.toggle('on', i === (navK > 0.5 ? 2 : 1)));
      const inPhrases = navK > 0.5;
      s.h1.textContent = inPhrases ? T2.phrases : T2.review;

      // Views cross on the switch.
      const vk = navK;
      show(s.rv, 1 - seg(vk, 0, 0.5), `translateY(${-vk * 14}px)`);
      show(s.pv, seg(vk, 0.5, 1), `translateY(${(1 - vk) * 14}px)`);

      // Review: show answer at 1.15, grade "Got it" at 3.9, next card slides in.
      const answered = t >= 1.15;
      s.c1.q.style.display = answered ? 'none' : '';
      s.ans.style.display = answered ? '' : 'none';
      const ansK = ease.out(seg(t, 1.15, 1.45));
      s.ans.style.opacity = String(ansK);
      s.ans.style.transform = `translateY(${(1 - ansK) * 8}px)`;
      s.grades[2].style.transform = `scale(${1 - bump(t, 3.85, 4.0) * 0.05})`;
      const out = ease.inOut(seg(t, 4.05, 4.45));
      show(s.c1.c, 1 - out, `translateX(${-out * 90}px)`);
      const inn = ease.outQuart(seg(t, 4.2, 4.65));
      show(s.c2.c, inn, `translateX(${(1 - inn) * 120}px)`);
      const done = t >= 4.05 ? 1 : 0;
      s.stats.textContent = inPhrases ? T2.count : T2.stats(done, 3 - done, 12);

      // Phrases: Send to Anki at 6.7 → Sending… → done note.
      s.send.textContent = t >= 6.72 && t < 7.4 ? T2.sending : T2.send(12);
      s.send.style.transform = `scale(${1 - bump(t, 6.62, 6.78) * 0.06})`;
      const nk = ease.out(seg(t, 7.4, 7.7)) * (1 - seg(t, 9.55, 9.7));
      s.note.style.display = nk > 0 ? '' : 'none';
      s.note.style.opacity = String(nk);
      s.rows.forEach((r, i) => {
        const k = ease.outQuart(seg(t, 5.55 + i * 0.07, 5.95 + i * 0.07));
        r.style.transform = `translateY(${(1 - k) * 16}px)`;
      });

      // Pointer: Show answer → Got it → My phrases → Send to Anki → back to Review.
      const b1 = s.btn1,
        g = s.good,
        nb = s.navBox,
        sb = s.sendBox;
      const p = s.pointer.at(t, [
        [0, 640, 470],
        [0.15, b1.cx, b1.cy + 4, 0.85],
        [1.6, g.cx, g.cy + 6, 1.1],
        [4.3, nb[2].x + 40, nb[2].cy + 4, 0.9],
        [5.8, sb.cx, sb.cy + 4, 0.75],
        [7.6, 700, 520, 1.0],
        [9.0, nb[1].x + 40, nb[1].cy + 4, 0.6],
        [9.75, 640, 470, 0.25],
      ]);
      s.pointer.draw(p[0], p[1], {
        o: seg(t, 0, 0.15) * (1 - seg(t, 9.75, 9.95)),
        press:
          bump(t, 1.0, 1.16) +
          bump(t, 3.82, 3.98) +
          bump(t, 5.2, 5.34) +
          bump(t, 6.6, 6.76) +
          bump(t, 9.5, 9.64),
      });

      // The one animated face: "?" on the question, "!" on the answer, happy on a grade and on Anki.
      const pose = s.face.poseAt(
        t,
        [
          [0, 'curious'],
          [1.15, 'aha', 0.52],
          [3.9, 'happy', 0.44],
          [4.7, 'curious', 0.45],
          [5.4, 'idle', 0.45],
          [6.75, 'think', 0.44],
          [7.4, 'happy', 0.44],
          [9.3, 'curious', 0.45],
        ],
        [2.6, 8.4],
      );
      s.face.svg.style.transform = `translateY(${-3 * (bump(t, 3.9, 4.2) + bump(t, 7.4, 7.7))}px)`;
      s.face.draw(pose);
    },
  };
})();
