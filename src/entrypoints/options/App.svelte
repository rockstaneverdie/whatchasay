<script lang="ts">
  import { onMount } from 'svelte';
  import {
    DEFAULT_SETTINGS,
    loadSettings,
    onSettingsChanged,
    type Settings,
  } from '../../core/storage/settings';
  import { pageT, type PageKey } from '../../i18n/pages';
  import { translate, type MessageKey } from '../../i18n';
  import Logo from '../../ui/brand/Logo.svelte';
  import ProviderHub from '../../ui/pages/ProviderHub.svelte';
  import { applyPageTheme } from '../../ui/pages/theme';
  import Data from './Data.svelte';
  import Phrases from './Phrases.svelte';
  import Review from './Review.svelte';
  import SettingsForm from './SettingsForm.svelte';
  import Sources from './Sources.svelte';

  const TABS = ['ai', 'review', 'phrases', 'settings'] as const;
  /** Sections of the one Settings page; old links (#look, #sources…) land on them. */
  const SECTIONS = ['learning', 'look', 'more', 'sources', 'keys', 'data'] as const;
  let moreOpen = $state(false);
  type Tab = (typeof TABS)[number];
  /** Old links (#settings) land on the AI tab. */
  const parse = (h: string): Tab =>
    (TABS as readonly string[]).includes(h)
      ? (h as Tab)
      : (SECTIONS as readonly string[]).includes(h)
        ? 'settings'
        : 'ai';

  let settings = $state<Settings | null>(null);
  let tab = $state<Tab>(parse(location.hash.slice(1)));

  const t = (key: PageKey, params?: Record<string, string | number>) =>
    pageT(settings?.uiLang ?? DEFAULT_SETTINGS.uiLang, key, params);

  onMount(() => {
    void loadSettings().then((s) => {
      settings = s;
      applyPageTheme(s.theme, s.uiLang);
    });
    const off = onSettingsChanged((s) => {
      if (!settings) return;
      settings.theme = s.theme;
      settings.uiLang = s.uiLang;
      applyPageTheme(s.theme, s.uiLang);
    });
    const onHash = () => {
      const h = location.hash.slice(1);
      tab = parse(h);
      // A section link scrolls to its part of the Settings page, unfolding "More" when it is there.
      if ((SECTIONS as readonly string[]).includes(h)) {
        if (!['learning', 'look'].includes(h)) moreOpen = true;
        setTimeout(() => document.getElementById(h)?.scrollIntoView(), 50);
      }
    };
    onHash();
    addEventListener('hashchange', onHash);
    return () => {
      off();
      removeEventListener('hashchange', onHash);
    };
  });

  $effect(() => {
    document.title = t('opt.title');
  });
</script>

<div class="layout">
  <aside>
    <a class="brand" href="#ai" aria-label="WhatchaSay?"><Logo class="logo" /></a>
    <nav aria-label="sections">
      {#each TABS as id (id)}
        <a href="#{id}" aria-current={tab === id ? 'page' : undefined}>{t(`opt.tab.${id}`)}</a>
      {/each}
    </nav>
  </aside>

  <main>
    {#if settings}
      {#if tab === 'ai'}
        <h1>{t('hub.title')}</h1>
        <p class="lead">{t('hub.lead')}</p>
        <ProviderHub bind:settings {t} />
        <section class="privacy">
          <h2>{t('opt.privacy')}</h2>
          <p>{t('opt.privacy.text')}</p>
        </section>
      {:else if tab === 'settings'}
        <h1>{t('opt.tab.settings')}</h1>
        <div class="sections">
          <div id="learning"><SettingsForm bind:settings section="learning" {t} /></div>
          <div id="look"><SettingsForm bind:settings section="look" {t} /></div>
          <!-- Everything beyond the everyday settings, for those who want it. -->
          <details id="more" class="more" bind:open={moreOpen}>
            <summary>{t('opt.more')}</summary>
            <SettingsForm bind:settings section="look-more" {t} />
            <SettingsForm bind:settings section="learning-more" {t} />
            <div id="sources"><Sources bind:settings {t} /></div>
            <div id="keys"><SettingsForm bind:settings section="keys" {t} /></div>
            <div id="data"><Data bind:settings {t} /></div>
          </details>
        </div>
      {:else if tab === 'review'}
        <Review {t} typeLabel={(type) => translate(settings?.uiLang ?? 'ru', `type.${type}` as MessageKey)} />
      {:else if tab === 'phrases'}
        <Phrases
          {t}
          typeLabel={(type) => translate(settings?.uiLang ?? 'ru', `type.${type}` as MessageKey)}
        />
      {/if}
    {/if}
  </main>
</div>

<style>
  .layout {
    display: grid;
    grid-template-columns: 220px minmax(0, 880px);
    gap: 40px;
    justify-content: center;
    padding: 32px 24px 80px;
  }

  aside {
    position: sticky;
    top: 32px;
    align-self: start;
  }

  .brand {
    display: block;
    margin: 0 0 24px 8px;
    color: var(--text);
  }

  .brand :global(.logo) {
    display: block;
    height: 28px;
    width: auto;
    max-width: 100%;
  }

  nav {
    display: grid;
    gap: 2px;
  }

  nav a {
    padding: 8px 12px;
    border-radius: var(--r-s);
    text-decoration: none;
    color: var(--muted);
    font-weight: 600;
  }

  nav a:hover {
    background: var(--sunken);
    color: var(--text);
  }

  nav a[aria-current='page'] {
    background: var(--surface);
    color: var(--text);
    box-shadow: inset 3px 0 0 var(--text);
  }

  h1 {
    margin: 0 0 6px;
    font-size: 28px;
    letter-spacing: -0.01em;
  }

  .lead {
    margin: 0 0 24px;
    color: var(--muted);
    max-width: 60ch;
  }

  .sections {
    display: grid;
    gap: 18px;
  }

  .more summary {
    cursor: pointer;
    padding: 12px 4px;
    font-weight: 800;
    color: var(--muted);
  }

  .privacy {
    margin-top: 32px;
    color: var(--muted);
    font-size: 14px;
  }

  .privacy h2 {
    font-size: 15px;
    color: var(--text);
  }

  @media (max-width: 760px) {
    .layout {
      grid-template-columns: 1fr;
      gap: 16px;
    }

    aside {
      position: static;
    }

    nav {
      display: flex;
      flex-wrap: wrap;
    }
  }
</style>
