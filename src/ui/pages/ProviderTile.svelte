<script lang="ts">
  import type { ProviderDef } from '../../core/ai/catalog';
  import ProviderLogo from './ProviderLogo.svelte';

  let { def, size = 36 }: { def: ProviderDef; size?: number } = $props();
</script>

<!-- The provider's own logo (Lobe Icons, MIT) on a neutral tile; mono logos follow the theme. -->
<span class="tile" style:--size="{size}px" aria-hidden="true">
  <span class="logo"><ProviderLogo id={def.id} /></span>
</span>

<style>
  .tile {
    display: inline-grid;
    flex: none;
    place-items: center;
    width: var(--size);
    height: var(--size);
    border-radius: calc(var(--size) * 0.3);
    background: var(--surface, #fff);
    box-shadow: inset 0 0 0 1.5px var(--line, #e6e1dc);
    color: var(--text, #161214);
  }

  .logo {
    display: block;
    width: 62%;
    height: 62%;
  }
</style>
