<script lang="ts">
  import { onDestroy, onMount, untrack } from 'svelte';
  import { lerpPose, shift, spring, easeInOut, toPath, type Pose } from './morph';
  import { OPEN_EYES, POSES, VIEWBOX, type Mood } from './mascot-shapes';

  interface Props {
    /** `hello` plays the introduction once, then rests in `idle`. */
    mood?: Mood | 'hello';
    /** Width in px; height follows the face. */
    size?: number;
    /** Eyes follow the pointer. */
    follow?: boolean;
    /** Hovering makes it curious ("?"). */
    react?: boolean;
    /** Malina sparks when it turns happy. */
    sparks?: boolean;
    label?: string;
    class?: string;
  }

  let {
    mood = 'idle',
    size = 64,
    follow = false,
    react = false,
    sparks = false,
    label,
    class: cls = '',
  }: Props = $props();

  type Step = { pose: Pose; ms: number; ease?: (t: number) => number; wait?: number };

  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const resting = (m: Mood | 'hello'): Mood => (m === 'hello' ? 'idle' : m);

  /** The first mood decides the starting face; later changes morph (see the effect below). */
  const initial = untrack(() => mood);
  let shown = $state.raw<Pose>(POSES[initial === 'hello' ? 'sleep' : initial]);
  let eye = $state({ x: 0, y: 0 });
  let hovered = $state(false);
  let burst = $state(0);
  let jolt = $state<{ kind: 'bounce' | 'shake' | 'pop'; n: number } | null>(null);
  let entered = $state(initial !== 'hello');

  let raf = 0;
  let queue: Step[] = [];
  let timers: ReturnType<typeof setTimeout>[] = [];
  let svg: SVGSVGElement | undefined = $state();
  let pointer = { x: 0, y: 0, active: false };
  let wanderStart = 0;
  let destroyed = false;

  const target = $derived<Mood>(hovered && react ? 'curious' : resting(mood));

  function later(fn: () => void, ms: number) {
    timers.push(setTimeout(fn, ms));
  }

  /** Runs pose steps one after another; a new call replaces whatever is still queued. */
  function play(steps: Step[]) {
    queue = steps;
    cancelAnimationFrame(raf);
    next();
  }

  function next() {
    const step = queue.shift();
    if (!step || destroyed) return;
    if (reduced || step.ms === 0) {
      shown = step.pose;
      if (queue.length) later(next, reduced ? 0 : (step.wait ?? 0));
      return;
    }
    const from = shown;
    const t0 = performance.now();
    const ease = step.ease ?? spring;
    const frame = (now: number) => {
      const t = Math.min(1, (now - t0) / step.ms);
      shown = lerpPose(from, step.pose, ease(t));
      if (t < 1) raf = requestAnimationFrame(frame);
      else if (queue.length) later(next, step.wait ?? 0);
    };
    raf = requestAnimationFrame(frame);
  }

  function goTo(m: Mood) {
    play([{ pose: POSES[m], ms: m === 'aha' ? 520 : 440 }]);
    if (reduced) return;
    if (m === 'happy') {
      jolt = { kind: 'bounce', n: (jolt?.n ?? 0) + 1 };
      if (sparks) burst++;
    } else if (m === 'aha') jolt = { kind: 'pop', n: (jolt?.n ?? 0) + 1 };
    else if (m === 'oops') jolt = { kind: 'shake', n: (jolt?.n ?? 0) + 1 };
  }

  // The eyes of an open face blink at a natural, irregular pace.
  function scheduleBlink() {
    if (reduced) return;
    later(
      () => {
        if (OPEN_EYES.has(target) && queue.length === 0) {
          const open = POSES[target];
          const closed = { ...open, le: POSES.blink.le, re: POSES.blink.re };
          play([
            { pose: closed, ms: 90, ease: easeInOut },
            { pose: open, ms: 150, ease: easeInOut },
          ]);
        }
        scheduleBlink();
      },
      2200 + Math.random() * 3800,
    );
  }

  // Idle faces glance around now and then; a thinking face keeps looking for the answer.
  function scheduleGlance() {
    if (reduced) return;
    later(
      () => {
        if (target === 'idle' && !pointer.active) {
          eye = { x: (Math.random() - 0.5) * 7, y: (Math.random() - 0.5) * 4 };
          later(() => (eye = { x: 0, y: 0 }), 1100);
        }
        scheduleGlance();
      },
      5000 + Math.random() * 4000,
    );
  }

  let looping = false;

  /** Runs only while something moves every frame: a thinking face or eyes that follow the pointer. */
  function ensureLoop() {
    if (reduced || looping || destroyed) return;
    if (!follow && target !== 'think') return;
    looping = true;
    requestAnimationFrame(loop);
  }

  function loop(now: number) {
    if (destroyed || (!follow && target !== 'think')) {
      looping = false;
      if (target !== 'think') eye = { x: 0, y: 0 };
      return;
    }
    if (target === 'think') {
      if (!wanderStart) wanderStart = now;
      const t = (now - wanderStart) / 1000;
      eye = { x: Math.sin(t * 2.6) * 4, y: -2 + Math.sin(t * 1.7) * 1.5 };
    } else {
      wanderStart = 0;
      if (follow && pointer.active && svg) {
        const r = svg.getBoundingClientRect();
        const dx = pointer.x - (r.left + r.width / 2);
        const dy = pointer.y - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy) || 1;
        const k = Math.min(1, d / 260);
        const goal = { x: (dx / d) * 4 * k, y: (dy / d) * 3 * k };
        eye = { x: eye.x + (goal.x - eye.x) * 0.18, y: eye.y + (goal.y - eye.y) * 0.18 };
      }
    }
    requestAnimationFrame(loop);
  }

  function onPointer(e: PointerEvent) {
    pointer = { x: e.clientX, y: e.clientY, active: true };
  }

  onMount(() => {
    if (initial === 'hello' && !reduced) {
      later(() => (entered = true), 30);
      play([
        { pose: POSES.sleep, ms: 0, wait: 380 },
        { pose: POSES.idle, ms: 460, wait: 420 },
        { pose: { ...POSES.idle, le: POSES.blink.le, re: POSES.blink.re }, ms: 90, ease: easeInOut },
        { pose: POSES.idle, ms: 160, wait: 380 },
        { pose: POSES.curious, ms: 620, wait: 1000 },
        { pose: POSES.wink, ms: 220, wait: 260 },
        { pose: POSES.idle, ms: 360 },
      ]);
    } else {
      entered = true;
      shown = POSES[target];
    }
    scheduleBlink();
    scheduleGlance();
    if (!reduced) {
      ensureLoop();
      if (follow) addEventListener('pointermove', onPointer, { passive: true });
    }
  });

  onDestroy(() => {
    destroyed = true;
    cancelAnimationFrame(raf);
    for (const t of timers) clearTimeout(t);
    removeEventListener('pointermove', onPointer);
  });

  // Mood changes after mount morph from wherever the face is.
  let lastTarget: Mood | null = null;
  $effect(() => {
    const m = target;
    if (lastTarget === null) {
      lastTarget = m;
      return;
    }
    if (m === lastTarget) return;
    lastTarget = m;
    goTo(m);
    ensureLoop();
  });

  const d = $derived({
    lb: toPath(shown.lb),
    rb: toPath(shown.rb),
    le: toPath(shift(shown.le, eye.x, eye.y)),
    re: toPath(shift(shown.re, eye.x, eye.y)),
  });
</script>

<svg
  bind:this={svg}
  class="mascot {cls}"
  class:entered
  class:turned={target === 'away'}
  viewBox={VIEWBOX}
  width={size || undefined}
  height={size ? Math.round((size * 84) / 104) : undefined}
  role={label ? 'img' : undefined}
  aria-label={label}
  aria-hidden={label ? undefined : 'true'}
  onpointerenter={() => (hovered = true)}
  onpointerleave={() => (hovered = false)}
>
  {#key jolt?.n}
    <g class="face {jolt?.kind ?? ''}">
      <path d={d.lb} stroke-width={shown.lb.w} />
      <path d={d.rb} stroke-width={shown.rb.w} />
      <path d={d.le} stroke-width={shown.le.w} />
      <path d={d.re} stroke-width={shown.re.w} />
    </g>
  {/key}
  {#if target === 'sleep' && !reduced}
    <g class="zz"><text x="96" y="40">z</text><text x="104" y="30">z</text></g>
  {/if}
  {#key burst}
    {#if burst > 0}
      <g class="sparks">
        {#each [0, 60, 120, 180, 240, 300] as a (a)}
          <line x1="64" y1="56" x2="64" y2="50" style:--a="{a}deg" />
        {/each}
      </g>
    {/if}
  {/key}
</svg>

<style>
  .mascot {
    display: block;
    overflow: visible;
    color: inherit;
    opacity: 0;
    transform: scale(0.6) translateY(6px);
    transition:
      opacity 0.35s ease,
      transform 0.6s cubic-bezier(0.34, 1.56, 0.64, 1);
  }

  .mascot.entered {
    opacity: 1;
    transform: none;
  }

  path {
    fill: none;
    stroke: currentColor;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .face {
    transform-box: fill-box;
    transform-origin: 50% 100%;
  }

  /* Turning away: the face rotates on its vertical axis, as if the head turned. */
  .turned .face {
    transform: translateX(-16%) rotate(-12deg);
  }

  .face {
    transition: transform 0.45s cubic-bezier(0.34, 1.56, 0.64, 1);
  }

  .bounce {
    animation: bounce 0.7s cubic-bezier(0.34, 1.56, 0.64, 1);
  }

  .pop {
    animation: pop 0.55s cubic-bezier(0.34, 1.56, 0.64, 1);
  }

  .shake {
    animation: shake 0.45s ease-in-out;
  }

  @keyframes bounce {
    0% {
      transform: translateY(0) scale(1, 1);
    }
    30% {
      transform: translateY(-9px) scale(0.96, 1.05);
    }
    60% {
      transform: translateY(0) scale(1.05, 0.95);
    }
    100% {
      transform: translateY(0) scale(1, 1);
    }
  }

  @keyframes pop {
    0% {
      transform: scale(1);
    }
    35% {
      transform: scale(1.1) translateY(-4px);
    }
    100% {
      transform: scale(1);
    }
  }

  @keyframes shake {
    0%,
    100% {
      transform: translateX(0);
    }
    20%,
    60% {
      transform: translateX(-4px) rotate(-2deg);
    }
    40%,
    80% {
      transform: translateX(4px) rotate(2deg);
    }
  }

  .zz text {
    fill: currentColor;
    font:
      800 12px/1 'Nunito Variable',
      'WhatchaSay Nunito',
      system-ui,
      sans-serif;
    animation: float 2.8s ease-in-out infinite;
  }

  .zz text:nth-child(2) {
    font-size: 9px;
    animation-delay: 1.4s;
  }

  @keyframes float {
    0% {
      opacity: 0;
      transform: translate(0, 6px);
    }
    40% {
      opacity: 1;
    }
    100% {
      opacity: 0;
      transform: translate(6px, -10px);
    }
  }

  .sparks line {
    stroke: var(--accent, #ff3d71);
    stroke-width: 5;
    stroke-linecap: round;
    transform-origin: 64px 56px;
    transform: rotate(var(--a)) translateY(-40px) scaleY(0.2);
    opacity: 0;
    animation: spark 0.7s cubic-bezier(0.2, 0.8, 0.3, 1) forwards;
  }

  @keyframes spark {
    0% {
      opacity: 1;
      transform: rotate(var(--a)) translateY(-34px) scaleY(0.2);
    }
    50% {
      opacity: 1;
      transform: rotate(var(--a)) translateY(-50px) scaleY(1.4);
    }
    100% {
      opacity: 0;
      transform: rotate(var(--a)) translateY(-60px) scaleY(0.2);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .mascot {
      transition: none;
    }

    .face,
    .sparks line {
      animation: none !important;
    }
  }
</style>
