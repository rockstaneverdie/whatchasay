import { defineConfig } from 'wxt';
import { fixedHostPermissions } from './src/core/ai/catalog';

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-svelte'],
  // The module ignores svelte.config.js. `css: 'injected'` appends component CSS to the shadow
  // root a component is mounted in, so the content script needs no web-accessible stylesheet.
  svelte: { vite: { compilerOptions: { runes: true, css: 'injected' } } },
  manifestVersion: 3,
  // Source archive for Mozilla's review (pnpm sign). It does not follow .gitignore, so secrets and
  // generated or local-only files are listed here.
  zip: {
    artifactTemplate: 'whatchasay-{{version}}-{{browser}}.zip',
    excludeSources: [
      '.env',
      '.env.*',
      '.e2e/**',
      'web-ext-artifacts/**',
      'eval/reports/**',
      'test/fixtures/media/**',
      'store/screenshots/**',
      // README GIFs (about 22 MB); brand/motion rebuilds them.
      'docs/media/**',
    ],
  },
  manifest: ({ mode, browser }) => {
    const e2e = mode === 'e2e';
    const firefox = browser === 'firefox';
    return {
      // Name and summary come from public/_locales (en, ru): the store shows each language's own summary.
      default_locale: 'en',
      name: '__MSG_extName__',
      description: '__MSG_extDescription__',
      // identity: the OpenRouter sign-in (launchWebAuthFlow). E2E builds get webRequest up front: tests
      // cannot click the permission grant (see D-008).
      // activeTab: the popup may read the current tab's URL to decide what to suggest.
      permissions: ['storage', 'identity', 'activeTab', ...(e2e ? ['webRequest'] : [])],
      // FR-S8 opt-in: spotting subtitle files the page loads.
      optional_permissions: e2e ? [] : ['webRequest'],
      // AI providers with fixed hosts (core/ai/catalog.ts), granted at install so a key works at once.
      host_permissions: [
        ...fixedHostPermissions(),
        // OpenSubtitles (FR-S7): granted up front so the welcome flow needs no extra prompt.
        'https://api.opensubtitles.com/*',
        'https://*.opensubtitles.com/*',
        // E2E builds talk to a local mock provider without the permission prompt.
        ...(e2e ? ['http://localhost/*'] : []),
      ],
      // Local and custom AI hosts (FR-A3), OpenSubtitles (FR-S7) and, for interception, all sites (FR-S8).
      optional_host_permissions: ['http://localhost/*', 'http://127.0.0.1/*', 'https://*/*', '<all_urls>'],
      action: { default_title: 'WhatchaSay?' },
      // The overlay's font (ui/fonts.ts). Chrome gives it a per-session URL, so pages cannot probe for it.
      web_accessible_resources: [
        {
          resources: ['fonts/*.woff2'],
          matches: ['<all_urls>'],
          ...(firefox ? {} : { use_dynamic_url: true }),
        },
      ],
      ...(firefox
        ? {
            browser_specific_settings: {
              gecko: {
                // Final: signed add-ons can never change it (D-019).
                id: 'whatchasay@rocksta.dev',
                // 140: built-in data-collection consent (see docs/decisions.md, D-003).
                strict_min_version: '140.0',
                // Subtitle text (possibly from the page's <track>) goes to the AI provider the user picked.
                data_collection_permissions: { required: ['websiteContent'] },
              },
              // Desktop is the target; this only keeps Android's minimum consistent with the consent API.
              gecko_android: { strict_min_version: '142.0' },
            },
          }
        : {
            // 116: storage.session in content-script-free contexts, ports keep the worker alive (110),
            // `world: 'MAIN'` content scripts (111), match_origin_as_fallback (99).
            minimum_chrome_version: '116',
            // A fixed key only in E2E builds, so tests know the chrome-extension:// id.
            ...(e2e ? { key: E2E_CHROME_KEY } : {}),
          }),
    };
  },
});

/** Public half of a throw-away key pair: pins the unpacked E2E build to id pbdompapeknpmaacigigpaahaocjpjfh (scripts/e2e.mjs). */
const E2E_CHROME_KEY =
  'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA0nH622bloDWlaQqfubVylLOUo2Yq0aPVE37ntTtZR5nmBga+oU8TvUsm59s1ngBd954CarudvwUIhHsMA/aJcg6QAlmqN6ptwU3QRmitnSfKVIxvqtnha3DVKwEcdtT3E1URY+K9Ad3vkkCSehxGlmhWx1+51g7aSOutP8pFQnZOqbz9cFdQ5OEZNpdldDEsIqajZ3E850dG7/GSTv6vwZWfs4xUPdKoAdDvgYwu22e2MNnwzwJVSVIozVpunXyEzEaRT2AVn91PRIMYKQOwJdbEMgII0/ik7uAEWDQfAVlofM5eLKg6UQ5Tm/jrB9+UGvzi4XGU2H6mi7mL/d0NUwIDAQAB';
