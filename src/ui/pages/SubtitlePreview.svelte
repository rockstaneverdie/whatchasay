<script lang="ts">
  import type { Settings } from '../../core/storage/settings';

  /** A small frame showing subtitles exactly as the settings place them on a video. */
  let { panel }: { panel: Settings['panel'] } = $props();

  // Invented lines (TZ 3.3).
  const LINES = ["Okay, you're on in five.", 'Break a leg!'];
  const SIDE = ['Did you bring the props?', "Okay, you're on in five.", 'Break a leg!', 'Thanks. I think.'];
</script>

<div class="frame" data-bg={panel.textBg} aria-hidden="true">
  {#if panel.layout === 'bottom'}
    <div
      class="subs"
      class:top={panel.position === 'top'}
      style:--offset="{panel.offsetPct}%"
      style:--scale={panel.fontScale}
    >
      {#each LINES as l, i (i)}
        <span class="row"
          ><span class="txt"
            >{#if i === 1}<span class="w">Break a leg</span>!{:else}{l}{/if}</span
          ></span
        >
      {/each}
    </div>
  {:else}
    <div
      class="side"
      class:left={panel.side === 'left'}
      style:width="{panel.widthPct}%"
      style:--scale={panel.fontScale}
    >
      {#each SIDE as l, i (i)}
        <p class:on={i === 2}>{l}</p>
      {/each}
    </div>
  {/if}
</div>

<style>
  .frame {
    position: relative;
    aspect-ratio: 16 / 9;
    overflow: hidden;
    border-radius: var(--r-m, 16px);
    background:
      radial-gradient(90% 80% at 30% 30%, #6b5a4c 0%, transparent 60%),
      linear-gradient(160deg, #2c3a4a, #121417);
    container-type: inline-size;
    font-family: var(--font);
  }

  .subs {
    position: absolute;
    left: 50%;
    bottom: var(--offset);
    transform: translateX(-50%);
    display: grid;
    justify-items: center;
    gap: 0.18em;
    width: max-content;
    max-width: 88%;
    font-size: calc(clamp(9px, 3.1cqw, 34px) * var(--scale));
    font-weight: 800;
    line-height: 1.32;
    text-align: center;
  }

  .subs.top {
    bottom: auto;
    top: var(--offset);
  }

  .row {
    display: block;
  }

  .txt {
    padding: 0.06em 0.4em 0.1em;
    border-radius: 0.35em;
    background: rgba(12, 10, 11, 0.6);
    color: #fff;
  }

  [data-bg='solid'] .txt {
    background: rgba(10, 8, 9, 0.92);
  }

  [data-bg='shadow'] .txt {
    background: transparent;
    text-shadow:
      0 0 2px #000,
      0 1px 3px #000,
      0 0 10px rgba(0, 0, 0, 0.7);
  }

  .w {
    border-bottom: 0.1em solid var(--accent);
  }

  .side {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 11%;
    display: grid;
    align-content: center;
    gap: 0.5em;
    padding: 0 0.8em;
    background: rgba(14, 11, 13, 0.6);
    color: #fff;
    font-size: calc(clamp(8px, 2.2cqw, 24px) * var(--scale));
    font-weight: 700;
  }

  .side.left {
    right: auto;
    left: 0;
  }

  [data-bg='shadow'] .side {
    background: transparent;
  }

  [data-bg='solid'] .side {
    background: rgba(10, 8, 9, 0.92);
  }

  .side p {
    margin: 0;
    opacity: 0.4;
  }

  .side p.on {
    opacity: 1;
    font-size: 1.2em;
    font-weight: 800;
  }
</style>
