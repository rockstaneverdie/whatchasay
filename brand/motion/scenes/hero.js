/*
 * hero — the core loop in ten seconds: a line goes by, you click the word you missed, the video
 * pauses, the card explains the idiom in this scene, S saves it, Space keeps watching.
 * Loops on a subtitle change, which is a cut anyway.
 */
(() => {
  const { el, seg, ease, bump, show, box, FilmPlate, Pointer, Keycap, lerp } = window.M;
  const { TEXT, Subs, Card, Toast, Launcher } = window.UI;

  const L = 10;
  const PAUSE = 2.0;
  const RESUME = 7.4;
  /** Video time: runs, stops while the card is open, runs again. */
  const vt = (t) => (t < PAUSE ? t : t < RESUME ? PAUSE : PAUSE + (t - RESUME));
  const VIDEO_LEN = PAUSE + (L - RESUME);

  const LINES = [
    "You still haven't fixed the oven?",
    "Hey, I'm not throwing in the towel just yet.",
    'Fine. Hand me the wrench.',
  ];
  const CARD = {
    en: {
      type: 'idiom',
      phrase: 'throwing in the towel',
      meaning: 'giving up',
      text: "A boxer's corner throws a towel into the ring to stop the fight. Theo means he isn't giving up on the oven yet.",
    },
    ru: {
      type: 'idiom',
      phrase: 'throwing in the towel',
      literal: 'бросать полотенце',
      meaning: 'сдаваться',
      text: 'Как в боксе: полотенце на ринге — бой окончен. Тео говорит, что ещё не сдаётся и починит печь.',
    },
  };

  let s = {};
  window.SCENES = window.SCENES || {};
  window.SCENES.hero = {
    duration: L,
    build(stage, lang) {
      const T = TEXT[lang];
      const canvas = el('canvas', 'plate', null, stage);
      canvas.width = 1920;
      canvas.height = 1080;
      s.plate = new FilmPlate(canvas, { seed: 11, period: VIDEO_LEN });
      s.progress = el('div', 'progress', '<i></i>', stage);
      s.launcher = new Launcher(stage);
      s.subs = new Subs(stage, LINES);
      s.pause = el('div', 'pausemark', null, stage);
      s.subs.set(1);
      s.word = s.subs.word(1, 3); // "throwing"
      s.card = new Card(stage, lang, CARD[lang]);
      s.card.place(box(s.word, stage));
      s.toast = new Toast(stage, T.saved);
      s.pointer = new Pointer(stage);
      s.keyS = new Keycap(stage, 'S');
      s.keySpace = new Keycap(stage, T.space);
      const wb = box(s.word, stage);
      s.target = [wb.cx + 6, wb.cy + 4];
    },
    render(t) {
      t = ((t % L) + L) % L;
      const v = vt(t);
      s.plate.draw(v);
      s.progress.firstChild.style.width = `${(34 + (v / VIDEO_LEN) * 3).toFixed(2)}%`;

      // Subtitles follow video time.
      s.subs.set(v < 0.9 ? 0 : v < VIDEO_LEN - 0.9 ? 1 : 2);

      // Pointer: comes in, hovers the word, clicks, then gets out of the way.
      const [tx, ty] = s.target;
      const p = s.pointer.at(t, [
        [0, 760, 250],
        [0.35, tx, ty, 1.05],
        [2.35, tx + 150, ty + 70, 0.7],
      ]);
      const hovering = t > 1.38 && t < 2.4;
      s.pointer.draw(p[0], p[1], {
        o: seg(t, 0, 0.2) * (1 - seg(t, 2.6, 2.9)),
        press: bump(t, 1.9, 2.06),
        help: hovering,
      });
      s.word.classList.toggle('hover', hovering && t < PAUSE);

      // Click → pause: the word turns raspberry, a pause mark blinks in.
      const open = t >= PAUSE && t < 7.35;
      s.word.classList.toggle('focus', open);
      s.word.classList.toggle('saved', t >= 5.75 && s.subs.current === 1);
      const pm = bump(t, PAUSE, PAUSE + 0.55);
      show(s.pause, pm * 0.9, `scale(${lerp(0.8, 1.05, seg(t, PAUSE, PAUSE + 0.55))})`);

      // The card: opens, thinks, answers, gets saved, closes on Space.
      const close = seg(t, 7.15, 7.35);
      const openK = t < PAUSE + 0.02 ? 0 : seg(t, PAUSE + 0.02, PAUSE + 0.4) * (1 - close);
      s.card.draw({
        open: close > 0 ? 1 - ease.in(close) : openK,
        loading: t < 2.75,
        shimmer: (t * 0.9) % 1,
        reveal: seg(t, 2.75, 3.1),
        stream: seg(t, 3.0, 4.05),
        done: seg(t, 4.05, 4.3),
        saved: t >= 5.75,
        savePress: bump(t, 5.7, 5.9),
      });
      if (close <= 0 && t < PAUSE + 0.02) show(s.card.e, 0);

      s.toast.draw(t, 5.78, 7.0);
      s.keyS.draw(t, 5.7);
      s.keySpace.draw(t, 7.12, { hold: 0.55 });

      // The mascot in the corner reacts: thinks while the AI answers, "!" on the answer, happy on save.
      const pose = s.launcher.m.poseAt(
        t,
        [
          [0, 'idle'],
          [PAUSE, 'think', 0.44],
          [2.75, 'aha', 0.52],
          [5.75, 'happy', 0.44],
          [7.7, 'idle', 0.5],
        ],
        [1.1, 8.6],
      );
      const hop = bump(t, 5.75, 6.05) * -3 + bump(t, 2.75, 2.95) * -2;
      s.launcher.m.svg.style.transform = `translateY(${hop}px)`;
      s.launcher.m.draw(pose);
    },
  };
})();
