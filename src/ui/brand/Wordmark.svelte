<script lang="ts">
  /**
   * "WhatchaSay?" as live Nunito text that arrives letter by letter; the final "?" lands last with
   * a bounce. Static under reduced motion. Pages only (the font is bundled there).
   */
  let { text = 'WhatchaSay?', delay = 300 }: { text?: string; delay?: number } = $props();
  const letters = $derived([...text]);
</script>

<span class="wordmark" aria-label={text} role="img">
  {#each letters as ch, i (i)}
    <span
      class="ch"
      class:q={ch === '?'}
      aria-hidden="true"
      style:animation-delay="{delay + i * 45 + (ch === '?' ? 220 : 0)}ms">{ch}</span
    >
  {/each}
</span>

<style>
  .wordmark {
    display: inline-flex;
    font-family: Nunito, system-ui, sans-serif;
    font-weight: 850;
    letter-spacing: -0.015em;
    line-height: 1;
  }

  .ch {
    display: inline-block;
    opacity: 0;
    transform: translateY(0.45em) rotate(4deg);
    animation: rise 0.6s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
  }

  .q {
    color: var(--accent, #ff3d71);
    transform-origin: 50% 90%;
    animation-name: drop;
    animation-duration: 0.8s;
  }

  @keyframes rise {
    to {
      opacity: 1;
      transform: none;
    }
  }

  @keyframes drop {
    0% {
      opacity: 0;
      transform: translateY(-0.9em) rotate(-25deg);
    }
    55% {
      opacity: 1;
      transform: translateY(0.06em) rotate(8deg) scale(1.05, 0.92);
    }
    75% {
      transform: translateY(-0.08em) rotate(-4deg);
    }
    100% {
      opacity: 1;
      transform: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .ch {
      opacity: 1;
      transform: none;
      animation: none;
    }
  }
</style>
