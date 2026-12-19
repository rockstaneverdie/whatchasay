<script lang="ts">
  import { sendBg } from '../core/messaging/types';
  import Card from './Card.svelte';
  import Subtitles from './Subtitles.svelte';
  import Launcher from './Launcher.svelte';
  import MediaForm from './MediaForm.svelte';
  import SearchDialog from './SearchDialog.svelte';
  import Panel from './Panel.svelte';
  import Toast from './Toast.svelte';
  import type { OverlayActions } from './actions';
  import type { ShadowSelection } from './host';
  import type { OverlayState } from './state.svelte';

  interface Props {
    ui: OverlayState;
    actions: OverlayActions;
    getSelection: () => ShadowSelection | null;
    /** The shadow `.root` element; theme is applied there so tokens resolve. */
    root: HTMLElement;
  }

  let { ui, actions, getSelection, root }: Props = $props();

  $effect(() => {
    root.dataset.theme = ui.theme;
    root.dataset.textBg = ui.settings.panel.textBg;
  });

  // Phrases saved earlier are marked when they come up again; loaded once a track exists.
  $effect(() => {
    if (!ui.track || ui.savedLoaded) return;
    ui.savedLoaded = true;
    void sendBg({ type: 'phrases/exprs' })
      .then((list) => (ui.savedExprs = list.map((e) => e.split(' '))))
      .catch(() => {});
  });

  const pickFile = () => actions.pickFile();
</script>

{#if ui.panelVisible}
  {#if ui.compact}
    <Subtitles {ui} {actions} {getSelection} onPickFile={pickFile} />
  {:else}
    <Panel {ui} {actions} {getSelection} onPickFile={pickFile} />
  {/if}
{/if}

{#if ui.launcherVisible || ui.menuOpen || (!ui.track && ui.panelVisible)}
  <Launcher {ui} {actions} onPickFile={pickFile} />
{/if}

{#if ui.dragOver}
  <div class="drop">
    <span>{ui.t('drop.hint')}</span>
  </div>
{/if}

{#if ui.mediaFormOpen}
  <MediaForm {ui} {actions} />
{/if}

{#if ui.searchOpen}
  <SearchDialog {ui} {actions} />
{/if}

{#if ui.card}
  <Card {ui} card={ui.card} {actions} {root} />
{/if}

<Toast {ui} {actions} />

<style>
  .drop {
    position: absolute;
    inset: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 3px dashed var(--accent);
    border-radius: 18px;
    background: rgba(0, 0, 0, 0.45);
    color: #fff;
    font-size: 20px;
    font-weight: 700;
  }
</style>
