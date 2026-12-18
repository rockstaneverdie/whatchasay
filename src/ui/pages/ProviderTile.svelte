<script lang="ts">
  import type { ProviderDef } from '../../core/ai/catalog';

  let { def, size = 36 }: { def: ProviderDef; size?: number } = $props();
</script>

<!-- A monogram in the provider's colour: recognisable without copying anyone's logo artwork. -->
<span class="tile" style:--tint={def.tint} style:--size="{size}px" aria-hidden="true">
  {#if def.glyph === 'sparkle'}
    <svg viewBox="0 0 24 24" width="62%" height="62%"
      ><path
        d="M12 2c.6 5.2 4.8 9.4 10 10-5.2.6-9.4 4.8-10 10-.6-5.2-4.8-9.4-10-10 5.2-.6 9.4-4.8 10-10z"
        fill="currentColor"
      /></svg
    >
  {:else}
    <span class="glyph" class:two={def.glyph.length > 1}>{def.glyph}</span>
  {/if}
</span>

<style>
  .tile {
    display: inline-grid;
    flex: none;
    place-items: center;
    width: var(--size);
    height: var(--size);
    border-radius: calc(var(--size) * 0.28);
    background: var(--tint);
    color: #fff;
  }

  .glyph {
    font-weight: 800;
    font-size: calc(var(--size) * 0.46);
    letter-spacing: -0.02em;
    line-height: 1;
  }

  .glyph.two {
    font-size: calc(var(--size) * 0.36);
  }
</style>
