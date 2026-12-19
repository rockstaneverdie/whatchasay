/*
 * Motion helpers for the WhatchaSay GIF stage. Every scene is a pure function of time: render(t)
 * sets the whole picture from t (seconds), so any frame can be drawn in any order and the renderer
 * can step through them deterministically. No CSS transitions or timers anywhere.
 */
(() => {
  const B = window.BRAND;

  // ---------- time ----------
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  /** Progress of t through [a, b], clamped to 0..1. */
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const lerp = (a, b, k) => a + (b - a) * k;
  const ease = {
    linear: (k) => k,
    out: (k) => 1 - (1 - k) ** 3,
    outQuart: (k) => 1 - (1 - k) ** 4,
    outExpo: (k) => (k >= 1 ? 1 : 1 - 2 ** (-10 * k)),
    in: (k) => k ** 3,
    inOut: (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2),
    inOutQuint: (k) => (k < 0.5 ? 16 * k ** 5 : 1 - (-2 * k + 2) ** 5 / 2),
    // The product's mascot spring (src/ui/brand/morph.ts).
    spring: (k) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 - Math.exp(-6 * k) * Math.cos(9 * k)),
    // A firmer spring for UI pops.
    pop: (k) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 - Math.exp(-7 * k) * Math.cos(11 * k)),
  };
  /** 0 → 1 → 0 bump over [a, b] (sine), handy for a press or a flash. */
  const bump = (t, a, b) => {
    const k = seg(t, a, b);
    return k <= 0 || k >= 1 ? 0 : Math.sin(Math.PI * k);
  };

  // ---------- DOM ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  function el(tag, cls, html, parent) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
  }
  function css(e, styles) {
    for (const k in styles) {
      const v = styles[k];
      if (k.startsWith('--')) e.style.setProperty(k, v);
      else e.style[k] = v;
    }
  }
  /** Shows/hides with opacity + optional transform, skipping work when invisible. */
  function show(e, o, transform) {
    e.style.opacity = String(o);
    e.style.visibility = o <= 0.001 ? 'hidden' : 'visible';
    if (transform != null) e.style.transform = transform;
  }
  /** Box of an element relative to the stage, unaffected by the transforms we set. */
  function box(e, stage) {
    const r = e.getBoundingClientRect();
    const s = stage.getBoundingClientRect();
    return {
      x: r.left - s.left,
      y: r.top - s.top,
      w: r.width,
      h: r.height,
      cx: r.left - s.left + r.width / 2,
      cy: r.top - s.top + r.height / 2,
    };
  }
  /** Splits text into word spans (keeps spaces as text nodes) and returns the spans. */
  function words(container, text, cls = 'w') {
    container.textContent = '';
    const out = [];
    text.split(/(\s+)/).forEach((part) => {
      if (!part) return;
      if (/^\s+$/.test(part)) container.appendChild(document.createTextNode(part));
      else out.push(el('span', cls, part.replace(/&/g, '&amp;').replace(/</g, '&lt;'), container));
    });
    return out;
  }

  // ---------- mascot (same geometry and morph as the extension) ----------
  const PARTS = ['lb', 'rb', 'le', 're'];
  const lerpStroke = (a, b, k) => ({
    pts: a.pts.map((v, i) => lerp(v, b.pts[i], k)),
    w: Math.max(0.5, lerp(a.w, b.w, k)),
  });
  const lerpPose = (a, b, k) => Object.fromEntries(PARTS.map((p) => [p, lerpStroke(a[p], b[p], k)]));
  const shiftStroke = (s, dx, dy) => ({ pts: s.pts.map((v, i) => v + (i % 2 ? dy : dx)), w: s.w });
  const n2 = (v) => (Math.round(v * 100) / 100).toString();
  function toPath(s) {
    const p = s.pts;
    let d = `M${n2(p[0])} ${n2(p[1])}`;
    for (let i = 2; i < p.length; i += 6)
      d += `C${n2(p[i])} ${n2(p[i + 1])} ${n2(p[i + 2])} ${n2(p[i + 3])} ${n2(p[i + 4])} ${n2(p[i + 5])}`;
    return d;
  }
  const POSES = B.POSES;
  const withBlink = (pose, k) =>
    k <= 0
      ? pose
      : { ...pose, le: lerpStroke(pose.le, POSES.blink.le, k), re: lerpStroke(pose.re, POSES.blink.re, k) };

  /**
   * A mascot face. `keys` is a list of [time, mood, durationSeconds]; the face morphs from the
   * previous pose with the product's spring. Blinks are given explicitly as times.
   */
  class Mascot {
    constructor(parent, { size = 64, color = 'currentColor', viewBox = B.VIEWBOX } = {}) {
      this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      this.svg.setAttribute('viewBox', viewBox);
      this.svg.setAttribute('class', 'mascot');
      this.svg.style.width = `${size}px`;
      this.svg.style.overflow = 'visible';
      this.paths = PARTS.map(() => {
        const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        p.setAttribute('fill', 'none');
        p.setAttribute('stroke', color);
        p.setAttribute('stroke-linecap', 'round');
        p.setAttribute('stroke-linejoin', 'round');
        this.svg.appendChild(p);
        return p;
      });
      parent.appendChild(this.svg);
    }
    /** Pose at time t from keyframes [[t, mood, dur, easeName?], ...] plus blink times. */
    poseAt(t, keys, blinks = []) {
      let pose = POSES[keys[0][1]];
      for (let i = 1; i < keys.length; i++) {
        const [kt, mood, dur = 0.45, e = 'spring'] = keys[i];
        if (t < kt) break;
        pose = lerpPose(pose, POSES[mood], ease[e](seg(t, kt, kt + dur)));
      }
      let blink = 0;
      for (const b of blinks) blink = Math.max(blink, bump(t, b, b + 0.24));
      return withBlink(pose, blink);
    }
    draw(pose, look = [0, 0]) {
      PARTS.forEach((p, i) => {
        let s = pose[p];
        if (p === 'le' || p === 're') s = shiftStroke(s, look[0], look[1]);
        this.paths[i].setAttribute('d', toPath(s));
        this.paths[i].setAttribute('stroke-width', n2(s.w));
      });
    }
  }

  // ---------- film plate: an out-of-focus night scene, drawn on a canvas ----------
  /**
   * Soft bokeh that drifts while the video plays. `vt` is video time; it stops when the video is
   * paused, so the picture freezes exactly like a paused player. Motion is periodic in `period`
   * seconds of video time so a GIF loops without a jump.
   */
  class FilmPlate {
    constructor(canvas, { seed = 3, period = 8, palette = 'warm' } = {}) {
      this.c = canvas;
      this.ctx = canvas.getContext('2d');
      this.period = period;
      let s = seed;
      const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      const warm = ['255,176,96', '255,140,70', '255,214,150', '255,96,120', '120,170,255'];
      const cool = ['120,170,255', '150,120,255', '255,176,96', '90,220,210'];
      const pal = palette === 'warm' ? warm : cool;
      this.dots = Array.from({ length: 18 }, () => ({
        x: rnd(),
        y: 0.08 + rnd() * 0.62,
        r: 16 + rnd() ** 2 * 60,
        a: 0.05 + rnd() * 0.12,
        c: pal[Math.floor(rnd() * pal.length)],
        k: 1 + Math.floor(rnd() * 2),
        ph: rnd() * Math.PI * 2,
        dx: 6 + rnd() * 18,
        dy: 3 + rnd() * 8,
      }));
    }
    draw(vt) {
      const { ctx, c } = this;
      const W = c.width,
        H = c.height,
        S = W / 960;
      const g = ctx.createLinearGradient(0, 0, W * 0.3, H);
      g.addColorStop(0, '#2a2026');
      g.addColorStop(0.55, '#16121a');
      g.addColorStop(1, '#0b0a0d');
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      // A warm practical light, upper left, like a kitchen lamp out of focus.
      const lamp = ctx.createRadialGradient(W * 0.28, H * 0.3, 0, W * 0.28, H * 0.3, W * 0.5);
      lamp.addColorStop(0, 'rgba(255,170,100,0.26)');
      lamp.addColorStop(1, 'rgba(255,170,100,0)');
      ctx.fillStyle = lamp;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      const w = (2 * Math.PI) / this.period;
      for (const d of this.dots) {
        const x = d.x * W + Math.sin(vt * w * d.k + d.ph) * d.dx * S;
        const y = d.y * H + Math.cos(vt * w * d.k + d.ph) * d.dy * S;
        const r = d.r * S;
        const rg = ctx.createRadialGradient(x, y, r * 0.55, x, y, r);
        rg.addColorStop(0, `rgba(${d.c},${d.a})`);
        rg.addColorStop(0.86, `rgba(${d.c},${d.a * 0.9})`);
        rg.addColorStop(1, `rgba(${d.c},0)`);
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      // Two figures as dark, blurred shapes: the scene has people in it, nobody in particular.
      ctx.fillStyle = 'rgba(8,6,9,0.55)';
      ctx.filter = `blur(${18 * S}px)`;
      ctx.beginPath();
      ctx.ellipse(W * 0.17, H * 0.95, W * 0.17, H * 0.5, 0, 0, Math.PI * 2);
      ctx.ellipse(W * 0.86, H * 1.0, W * 0.2, H * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.filter = 'none';
      const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.7);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, 'rgba(0,0,0,0.55)');
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, W, H);
    }
  }

  // ---------- pointer ----------
  const ARROW =
    '<svg viewBox="0 0 24 28" width="22" height="26"><path d="M3 2 L3 21 L8 16.5 L11.4 24.4 L14.6 23 L11.3 15.4 L18 15.4 Z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  const HELP = '<span class="q">?</span>';
  class Pointer {
    constructor(stage) {
      this.e = el('div', 'pointer', ARROW + HELP, stage);
    }
    /** keys: [[t, x, y, dur?], ...]; moves with an ease-in-out between keys. */
    at(t, keys) {
      let x = keys[0][1],
        y = keys[0][2];
      for (let i = 1; i < keys.length; i++) {
        const [kt, kx, ky, dur = 0.6] = keys[i];
        const k = ease.inOut(seg(t, kt, kt + dur));
        x = lerp(x, kx, k);
        y = lerp(y, ky, k);
      }
      return [x, y];
    }
    draw(x, y, { o = 1, press = 0, help = false } = {}) {
      this.e.style.opacity = String(o);
      this.e.style.transform = `translate(${x - 3}px, ${y - 2}px) scale(${1 - press * 0.14})`;
      this.e.classList.toggle('help', help);
    }
  }

  /** A key press shown in the corner, clearly an annotation and not part of the UI. */
  class Keycap {
    constructor(stage, label, { right = 22, bottom = 22, cls = '' } = {}) {
      this.e = el('div', `keycap ${cls}`, `<kbd>${label}</kbd>`, stage);
      css(this.e, { right: `${right}px`, bottom: `${bottom}px` });
    }
    draw(t, at, { hold = 0.9 } = {}) {
      const o = seg(t, at - 0.18, at - 0.04) * (1 - seg(t, at + hold, at + hold + 0.2));
      const press = bump(t, at - 0.02, at + 0.16);
      show(this.e, o, `translateY(${(1 - ease.out(seg(t, at - 0.18, at))) * 8 + press * 3}px)`);
      this.e.firstChild.style.boxShadow = `0 ${4 - press * 3}px 0 rgba(0,0,0,0.35)`;
    }
  }

  /** The logo as in src/ui/brand/Logo.svelte: raspberry word, then the "?" face in currentColor. */
  window.LOGO_SVG = (cls = '', word = '#ff3d71') => {
    const W = B.WORDMARK;
    const b = W.baseline;
    const scale = (b * 1.25) / 64;
    const markX = W.width + 0.32 * b;
    const markY = b - 64 * scale - 0.04 * b;
    const minY = Math.min(0, markY);
    const width = Math.ceil(markX + 80 * scale);
    const height = Math.ceil(Math.max(W.height, markY + 64 * scale) - minY);
    return `<svg class="${cls}" xmlns="http://www.w3.org/2000/svg" viewBox="0 ${minY.toFixed(2)} ${width} ${height}"><path d="${W.d}" fill="${word}"/><g transform="translate(${markX.toFixed(2)} ${markY.toFixed(2)}) scale(${scale.toFixed(4)}) translate(-24 -22)"><path d="M28 46L52 50.5M72 42A14 14 0 1 1 95.9 49.9C91 53 86 55 86 60" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="40" cy="78" r="8" fill="currentColor"/><circle cx="86" cy="78" r="8" fill="currentColor"/></g></svg>`;
  };

  window.M = {
    B,
    clamp,
    seg,
    lerp,
    ease,
    bump,
    $,
    $$,
    el,
    css,
    show,
    box,
    words,
    Mascot,
    POSES,
    lerpPose,
    FilmPlate,
    Pointer,
    Keycap,
  };
})();
