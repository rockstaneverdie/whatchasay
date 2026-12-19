/*
 * setup — "paste any key": the hub recognises a Groq key, selects Groq, moves the key into its card
 * and checks it by itself (src/ui/pages/ProviderHub.svelte, onAnyKey). The key is an obvious
 * placeholder. Loops back to the first state with a short crossfade.
 */
(() => {
  const { el, seg, ease, bump, show, box, Mascot, Pointer, Keycap, lerp } = window.M;
  const L = 6.4;

  const T = {
    en: {
      title: 'Connect an AI',
      lead: 'Explanations are written by the AI you pick. The key stays in this browser and never reaches websites.',
      paste: 'Already have a key? Paste any — we will tell which provider it is',
      ph: 'Paste an API key',
      detected: 'This is a Groq key.',
      badges: { free: 'Free', 'free-models': 'Free models', paid: 'Paid' },
      reco: 'Recommended to start',
      account: 'Account',
      key: 'Key',
      check: 'Check',
      checking: 'Checking…',
      signup: 'Sign up ↗',
      getKey: 'Get a key ↗',
      ok: '✓ Connected',
      okDetail: 'llama-3.3-70b-versatile · answered in 0.6 s',
      noAcc: (n) => `No ${n} account? Signing up takes a minute.`,
      blurb: {
        gemini: 'A free key in a minute. Enough for daily watching.',
        groq: 'Free tier and very fast answers from open models.',
      },
    },
    ru: {
      title: 'Подключите нейросеть',
      lead: 'Объяснения пишет ИИ, которого вы выберете. Ключ хранится только в этом браузере и не попадает на сайты.',
      paste: 'Уже есть ключ? Вставьте любой — провайдера определим сами',
      ph: 'Вставьте API-ключ',
      detected: 'Это ключ Groq.',
      badges: { free: 'Бесплатно', 'free-models': 'Есть бесплатные', paid: 'Платно' },
      reco: 'Рекомендуем для начала',
      account: 'Аккаунт',
      key: 'Ключ',
      check: 'Проверить',
      checking: 'Проверяем…',
      signup: 'Зарегистрироваться ↗',
      getKey: 'Получить ключ ↗',
      ok: '✓ Подключено',
      okDetail: 'llama-3.3-70b-versatile · ответ за 0,6 с',
      noAcc: (n) => `Нет аккаунта ${n}? Регистрация занимает минуту.`,
      blurb: {
        gemini: 'Бесплатный ключ за минуту. Хватает на ежедневный просмотр.',
        groq: 'Бесплатный тариф и очень быстрые ответы на открытых моделях.',
      },
    },
  };
  const LIST = [
    ['gemini', 'Google Gemini', 'free'],
    ['openrouter', 'OpenRouter', 'free-models'],
    ['groq', 'Groq', 'free'],
    ['openai', 'OpenAI', 'paid'],
    ['anthropic', 'Anthropic Claude', 'paid'],
    ['deepseek', 'DeepSeek', 'paid'],
    ['mistral', 'Mistral', 'free'],
  ];
  const KEY = 'gsk_EXAMPLE00000000000000000000000000';

  const STYLE = `
  .hub{position:absolute;inset:0;background:#f6f4f1;color:#161214;font:500 15px/1.5 Nunito,sans-serif;
    --surface:#fff;--sunken:#eeebe6;--muted:#6b6468;--line:#e6e1dc;--accent:#ff3d71;--on-accent:#2b0512;--accent-text:#c8174b;--accent-soft:rgba(255,61,113,.13)}
  .hub h1{position:absolute;left:32px;top:16px;margin:0;font-size:26px;font-weight:800;letter-spacing:-.01em}
  .hub .lead{position:absolute;left:32px;top:52px;margin:0;width:896px;color:var(--muted);font-size:14px}
  .hub .plbl{position:absolute;left:32px;top:84px;font-size:13px;font-weight:800}
  .hub .field{position:absolute;left:32px;top:106px;width:896px;height:40px;padding:8px 14px;border:1.5px solid var(--line);border-radius:12px;background:#fff;color:var(--muted);font-size:14.5px;white-space:nowrap;overflow:hidden}
  .hub .field.focus{border-color:#161214;box-shadow:0 0 0 3px rgba(255,61,113,.25)}
  .hub .field.has{color:#161214;font-family:ui-monospace,Consolas,monospace;font-size:13.5px;padding-top:10px}
  .hub .pnote{position:absolute;left:34px;top:148px;font-size:13px;font-weight:700;color:var(--accent-text)}
  .hub .list{position:absolute;left:32px;top:174px;width:290px;padding:8px;border:2px solid var(--line);border-radius:22px;background:#fff;display:grid;gap:4px}
  .hub .pick{position:relative;z-index:1;display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:center;min-height:46px;padding:6px 10px 6px 6px;font-weight:750}
  .hub .pick .lg{width:32px;height:32px;border-radius:9px;border:1.5px solid var(--line);display:grid;place-items:center;background:#fff}
  .hub .pick .lg svg{width:20px;height:20px}
  .hub .pick .nm{font-size:14.5px}
  .hub .badge{font-size:12px;font-weight:600;color:var(--muted)}
  .hub .tag{display:inline-block;padding:2px 9px;border-radius:999px;background:var(--sunken);font-size:12px;font-weight:800;white-space:nowrap}
  .hub .tag.soft{background:var(--accent-soft);color:var(--accent-text)}
  .hub .tag.mark{background:var(--accent);color:var(--on-accent)}
  .hub .sel{position:absolute;left:8px;width:270px;height:46px;border:2px solid #161214;border-radius:16px;background:#fff}
  .hub .detail{position:absolute;left:340px;top:174px;width:588px;height:400px}
  .hub .dcard{position:absolute;inset:0;padding:22px 24px;border:2px solid var(--line);border-radius:22px;background:#fff}
  .hub .dcard header{display:flex;gap:16px;align-items:center}
  .hub .dcard .big{width:52px;height:52px;border-radius:14px;border:1.5px solid var(--line);display:grid;place-items:center}
  .hub .dcard .big svg{width:30px;height:30px}
  .hub .dcard h3{margin:0;font-size:21px}
  .hub .dcard header p{margin:2px 0 0;color:var(--muted);font-size:14px}
  .hub .reco{display:inline-block;margin:12px 0 0;padding:4px 12px;border-radius:999px;background:var(--accent-soft);color:var(--accent-text);font-size:13px;font-weight:800}
  .hub ol{display:grid;gap:12px;margin:14px 0 0;padding:0;list-style:none}
  .hub li{position:relative;display:grid;gap:6px;padding-left:42px}
  .hub li i{position:absolute;left:0;top:-2px;width:28px;height:28px;border-radius:50%;background:var(--sunken);font:normal 900 14px/28px Nunito;text-align:center}
  .hub .st{font-weight:800}
  .hub .rowx{display:flex;gap:10px;align-items:center}
  .hub .sm{color:var(--muted);font-size:13.5px}
  .hub .b{display:inline-flex;align-items:center;padding:8px 16px;border-radius:12px;border:1.5px solid var(--line);background:#fff;font-weight:800;font-size:14px}
  .hub .b.mark{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
  .hub .b.primary{background:#161214;border-color:#161214;color:#fff}
  .hub .b.dis{background:#8a8487;border-color:#8a8487;color:#fff}
  .hub .kf{height:38px;width:100%;padding:8px 12px;border:1.5px solid var(--line);border-radius:12px;font:500 13.5px/20px ui-monospace,Consolas,monospace;color:var(--muted);letter-spacing:.06em}
  .hub .kf.has{color:#161214}
  .hub .res{display:flex;gap:8px;align-items:center}
  .hub .fade{position:absolute;left:0;right:0;bottom:0;height:36px;background:linear-gradient(rgba(246,244,241,0),#f6f4f1)}
  `;

  const s = {};
  window.SCENES = window.SCENES || {};
  window.SCENES.setup = {
    duration: L,
    build(stage, lang) {
      const t = T[lang];
      s.t = t;
      el('style', null, STYLE, stage);
      const hub = el('div', 'hub', null, stage);
      el('h1', null, t.title, hub);
      el('p', 'lead', t.lead, hub);
      el('div', 'plbl', t.paste, hub);
      s.field = el('div', 'field', t.ph, hub);
      s.note = el('div', 'pnote', t.detected, hub);
      const list = el('div', 'list', null, hub);
      s.sel = el('div', 'sel', null, list);
      s.rows = LIST.map(([id, name, badge]) => {
        const r = el('div', 'pick', null, list);
        el('span', 'lg', window.BRAND.logos[id], r);
        el('span', 'nm', name, r);
        el('span', id === 'gemini' ? 'tag soft' : 'badge', t.badges[badge], r);
        return r;
      });
      const detail = el('div', 'detail', null, hub);
      const card = (id, name, reco) => {
        const c = el('div', 'dcard', null, detail);
        const h = el('header', null, null, c);
        el('span', 'big', window.BRAND.logos[id], h);
        el('div', null, `<h3>${name}</h3><p>${t.blurb[id]}</p>`, h);
        if (reco) el('span', 'reco', t.reco, c);
        const ol = el('ol', null, null, c);
        el(
          'li',
          null,
          `<i>1</i><div class="rowx"><div style="flex:1"><div class="st">${t.account}</div><span class="sm">${t.noAcc(name)}</span></div><span class="b">${t.signup}</span></div>`,
          ol,
        );
        const k = el(
          'li',
          null,
          `<i>2</i><div class="rowx"><span class="st" style="flex:1">${t.key}</span><span class="b mark">${t.getKey}</span></div>`,
          ol,
        );
        const kf = el('div', 'kf', id === 'gemini' ? 'AIza… / AQ.…' : 'gsk_…', k);
        const ch = el('li', null, `<i>3</i><span class="st">${t.check}</span>`, ol);
        const row = el('div', 'rowx', null, ch);
        const btn = el('span', 'b dis', t.check, row);
        const res = el('span', 'res', null, row);
        return { c, kf, btn, res };
      };
      s.gem = card('gemini', 'Google Gemini', true);
      s.groq = card('groq', 'Groq', false);
      const faceBox = el('span', null, null, s.groq.res);
      s.face = new Mascot(faceBox, { size: 30, color: '#161214' });
      s.okTag = el('span', 'tag mark', t.ok, s.groq.res);
      s.okText = el('span', 'sm', t.okDetail, s.groq.res);
      el('div', 'fade', null, hub);
      s.pointer = new Pointer(stage);
      s.keyV = new Keycap(stage, 'Ctrl + V');
      s.rowY = s.rows.map((r) => r.offsetTop);
      s.fieldBox = box(s.field, stage);
    },
    render(time) {
      const t = ((time % L) + L) % L;
      const T2 = s.t;
      // Reset crossfade at the end of the loop: the whole page fades back to the first state.
      const reset = false; // the loop restarts on a cut, like a fresh page
      const moved = t >= 1.25 && !reset;

      s.field.classList.toggle('focus', t >= 0.75 && t < 1.25);
      s.field.classList.toggle('has', t >= 1.05 && t < 1.25);
      s.field.textContent = t >= 1.05 && t < 1.25 ? KEY : T2.ph;
      const nk = ease.out(seg(t, 1.2, 1.4));
      show(s.note, nk, `translateY(${(1 - nk) * -4}px)`);

      // Selection slides from Gemini to Groq.
      // The product moves the outline at once (no slide); a small pop marks the change.
      const onGroq = t >= 1.25;
      s.sel.style.top = `${s.rowY[onGroq ? 2 : 0]}px`;
      s.sel.style.transform = `scale(${1 + 0.03 * bump(t, 1.25, 1.45)})`;

      // Detail card crossfades to Groq with the key already inside.
      // The card swaps at once, as in the product; the new one settles a few pixels.
      const ck = ease.out(seg(t, 1.25, 1.5));
      show(s.gem.c, t < 1.25 ? 1 : 0);
      show(s.groq.c, t < 1.25 ? 0 : 0.5 + 0.5 * ck, `translateY(${(1 - ck) * 6}px)`);
      s.groq.kf.textContent = moved ? '•'.repeat(34) : 'gsk_…';
      s.groq.kf.classList.toggle('has', moved);

      // The check starts by itself: Checking… then Connected.
      const checking = t >= 1.6 && t < 2.7;
      const ok = t >= 2.7;
      s.groq.btn.className = `b ${checking ? 'dis' : 'primary'}`;
      s.groq.btn.textContent = checking ? T2.checking : T2.check;
      s.face.svg.parentElement.style.display = t >= 1.6 ? '' : 'none';
      const okk = ease.out(seg(t, 2.7, 2.95));
      show(s.okTag, okk, `scale(${lerp(0.85, 1, ease.pop(seg(t, 2.7, 3.05)))})`);
      show(s.okText, ease.out(seg(t, 2.8, 3.1)));
      s.okTag.style.display = ok ? '' : 'none';
      s.okText.style.display = ok ? '' : 'none';
      const pose = s.face.poseAt(
        t,
        [
          [0, 'curious'],
          [1.6, 'think', 0.44],
          [2.7, 'happy', 0.44],
        ],
        [4.6],
      );
      s.face.svg.style.transform = `translateY(${-3 * bump(t, 2.7, 3.0)}px)`;
      s.face.draw(pose);

      // Pointer: into the field, paste, then rest out of the way.
      const f = s.fieldBox;
      const p = s.pointer.at(t, [
        [0, 520, 300],
        [0.1, f.x + 220, f.cy + 3, 0.6],
        [1.5, 640, 470, 0.9],
      ]);
      s.pointer.draw(p[0], p[1], { o: seg(t, 0, 0.12) * (1 - seg(t, 2.4, 2.7)), press: bump(t, 0.7, 0.84) });
      s.keyV.draw(t, 1.0, { hold: 0.6 });
    },
  };
})();
