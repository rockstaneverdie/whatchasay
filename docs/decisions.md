# Decisions (ADR-lite)

Short records of choices made where the TZ leaves room or reality forced a deviation.

## D-001 TypeScript 6.0, not 7.x

`typescript@latest` is 7.0 (native compiler). `typescript-eslint` (peer `<6.1`) and `svelte-check` (peer `^5 || ^6`)
do not support it yet, so the repo pins `typescript ~6.0`. Revisit when both tools support 7.

## D-002 pnpm virtual store outside the project (Windows only)

The working copy lives under a very long path; esbuild's binary inside `node_modules/.pnpm` exceeded Windows
`MAX_PATH` (260) and could not be spawned. `pnpm-workspace.yaml` sets `virtualStoreDir` to a short path in the
user profile. On a short checkout path (e.g. `C:\dev\subtext`) the line can be removed.

## D-003 Firefox minimum version 140 (TZ says ≥ 128)

Since 2025-11-03 new Firefox extensions must declare `data_collection_permissions` and use Firefox's built-in
consent, which exists from Firefox 140 (desktop). Older versions would need a custom consent flow. Firefox 128 ESR is
out of support by now, so `strict_min_version` is `140.0`. Declared category: `websiteContent` (required) — subtitle
text, which may come from the page's `<track>`, is sent to the AI provider the user configured. Nothing else is
transmitted; there is no telemetry.

## D-004 Test media is a generated WAV, not a video file

No ffmpeg on the dev machine, and the TZ asks for generated or CC0 media. `scripts/gen-fixture-media.mjs` writes
WAV files (8-bit PCM) that Firefox plays inside `<video>`. Tone pulses sit exactly on the cue windows of
`sample.srt`, so sync can be checked by ear. The fixture player paints a gradient behind the transparent video.

## D-005 E2E in real Firefox via WebDriver

`web-ext run` gives a manual session only. For repeatable checks `scripts/e2e.mjs` installs the built zip as a
temporary add-on through Selenium/geckodriver, loads `test/fixtures/*.html` from a local server and takes
screenshots into `.e2e/`. Selenium Manager downloads geckodriver on first run.

## D-007 Default Gemini model and thinking

Checked on 2026-10-22 against ai.google.dev: stable text models are `gemini-3.8-flash` (newest Flash) and
`gemini-3.5-flash-lite` (fastest); 2.0 models are shut down. Default: `gemini-3.8-flash`, with
`generationConfig.thinkingConfig.thinkingLevel: "low"` for Gemini 3+/4 models to keep the first token fast. If a model
rejects the thinking config (HTTP 400 mentioning thinking) the request is retried once without it. The model list in
the options comes from `GET /v1beta/models` (filtered to `generateContent`). The `generateContent` API is used as the
TZ asks (FR-A2), not the newer Interactions API. If first-token latency on the free tier is too high, switch the
default to `gemini-3.5-flash-lite` — that needs a measurement with a real key (not available to the agent).

## D-008 E2E build mode

WebDriver Classic cannot drive privileged `moz-extension://` pages, so options cannot be clicked in tests. `pnpm
build:e2e` (`wxt build --mode e2e`) builds into `.output/firefox-mv3-e2e` with two differences: a window-message hook
on pages (`src/utils/e2e-hooks.ts`, set settings / call background handlers, never secrets) and `http://localhost/*` in
`host_permissions` for the mock provider (`scripts/mock-ai.mjs`). The production build contains neither — the hook is
behind `import.meta.env.MODE === 'e2e'` and is tree-shaken. The options UI itself is covered by component tests and
manual checks.

## D-009 Panel leaves the player's control bar free

A full-height panel covered the site's own controls (fullscreen button, seek bar) on the right. The panel now ends
`clamp(44px, 11%, 84px)` above the bottom of the video. Found by the E2E fullscreen scenario.

## D-010 Selections snap to whole words

A mouse selection that starts or ends inside a word is extended to the word edges before it is sent as `SELECTED`
(each word is its own span, so this is exact). Half-words only confused the model.

## D-011 Offset semantics

`offsetMs` is a display shift: +300 ms shows every cue 300 ms later (`]` when subtitles come too early). Internally the
lookup time is `currentTime − offset`, which is the TZ's `currentTime + offset` with the sign flipped to match the keys.

## D-012 Storage location

IndexedDB (library, explanations cache, phrases, feedback) lives in the background page's origin. A content script's
IndexedDB would belong to the website, so it would be split per site and visible to the site. Content scripts reach it
through typed `runtime.sendMessage` calls.

## D-006 `web-ext lint` warning about `innerHTML`

The only `UNSAFE_VAR_ASSIGNMENT` comes from the Svelte runtime, which builds static templates via `innerHTML` of
compile-time strings. Our code never assigns HTML (ESLint forbids `innerHTML`/`outerHTML` and `{@html}`); model
output is rendered as text nodes with a tiny `**bold**` splitter.

## D-013 OpenSubtitles: user key, unofficial contract check, opt-in sniffing (M4)

The TZ asks for the user's own OpenSubtitles key (BYOK). OpenSubtitles recommends one developer key per application;
if that becomes a problem for the store listing, the owner decides between BYOK and an app key behind a proxy (M6).
The API reference (Stoplight) only renders in a browser, so the contract — `Api-Key` + `User-Agent` headers,
`/subtitles` with sorted lower-case parameters, two-step `/download`, `/login` token, `406` for an exhausted download
quota — was taken from secondary sources and is exercised against `scripts/mock-opensubtitles.mjs`. Firefox does let an
extension set `User-Agent` on `fetch` (checked in E2E). Not yet checked against the real API with a real key.

Page-loaded subtitle files (FR-S8) are spotted from response headers only, behind the optional `webRequest`
permission: granting it in the "Sources" tab is the opt-in, revoking it turns the feature off. The listener is
registered in the background's first turn so the event page wakes for it. HLS `X-TIMESTAMP-MAP` is not applied;
segmented captions use their cue times as written.

## D-014 Product renamed to "WhatchaSay?"; technical ids unchanged

Everything a user sees (manifest name, UI, prompt persona, `User-Agent`, log prefix, export file names, README) says
WhatchaSay?. Internal ids stay as they were so local data survives: the add-on id `subtext@subtext-extension.invalid`,
the IndexedDB name `subtext`, the shadow host tag `subtext-overlay`, the explain port name. The add-on id should be
replaced with a final one before the first AMO upload (M6) — after that it can never change. `PROMPT_VERSION` was
bumped because the persona name is part of the prompt.

## D-015 Third-party players in the TZ (v1.1)

The owner asked that the extension work on third-party video players, including unofficial sites. It is site-agnostic
already, so the TZ now requires robust generic support for third-party and embedded players (FR-V5…V10, M4b) without
naming illegal sources as a target: the TZ's own 3.3 and Mozilla's add-on policies rule out positioning the product for
unlicensed content, and that would put the AMO listing at risk. Testing is done on legal sites only.

## D-016 Live test on a real third-party player (Wikimedia Commons, 2026-10-23)

`pnpm e2e live` runs `scripts/e2e-live.mjs` against Sintel (Blender Foundation, CC-BY) on Wikimedia Commons: a poster
player that opens a video.js player in a modal, 43 page subtitle tracks, captions fetched from `api.php`. AI answers
come from the local mock. Passed: overlay follows the real player, page tracks listed, the page-loaded VTT spotted
(FR-S8), English track imported (26 cues), compact mode on the 898 px player (7.7), side panel in sync with the page's
own captions (10 of 11 samples with a cue agreed; the other fell on a cue boundary), word click pauses, card streams,
Space resumes, panel visible in video.js fullscreen.

Three bugs found there and fixed, each with a local regression test:

1. A player inserted paused next to a poster `<video>` and started later never received the overlay — the watcher
   only re-ranked when the order changed. Now every `play` event lets the app choose again (`m4b-lazy-player-swap`).
2. Track labels wrapped in bidi controls (`English \u202A(en)\u202C`) displayed the language twice and broke matching.
   Labels are cleaned; the language is added only when the label lacks it.
3. Tracks imported from page tracks, OpenSubtitles or page-loaded files were never saved to the library
   (`DataCloneError`: a Svelte state proxy in the message), so a reload lost them. `sendBg` now sends plain data;
   `m3-page-track-import` reloads and checks the restore.

## D-017 Third-party and embedded players (M4b, FR-V5…V10)

All of it stays generic: no host names, selectors or player-specific code.

- **Early start (FR-V8).** The content script runs at `document_start` in every frame, so our capturing key listeners
  are registered before a page's own; a site's window-level Space handler no longer wins
  (`m4b-layered-player`).
- **Hotkeys across frames (FR-V5).** Each frame reports `{hasVideo, hasTrack, cardOpen}` to the background
  (`frames/state`, debounced, only on change). The registry is kept in `storage.session` so it survives the event page
  going to sleep. A key pressed in a frame without a player is routed with the same pure `routeKey` and relayed
  (`hotkey/relay`) to the best frame via `tabs.sendMessage` with `frameId` (card > track > video, lowest id on ties).
  Keys typed into editable fields are never touched. The relay carries the key code and modifiers only.
- **Shadow DOM (FR-V6).** Videos are searched through open shadow roots; ancestry and fullscreen checks use the
  composed tree. Closed shadow roots are not entered: `openOrClosedShadowRoot` is used only to tell the popup that a
  player exists that we cannot reach (`popup.closedPlayer`), never to mount into it.
- **Layers above the video (FR-V7).** After attaching and every couple of seconds the host hit-tests two points (the
  launcher and the panel area). If another layer covers them, the host moves up to the lowest common ancestor shared
  with that layer, at most 4 steps, and never to `body`/`html` or to an element much larger than the video. Checked
  with real WebDriver clicks over a full-size click catcher.
- **Fullscreen (FR-V10).** Nothing can be drawn over a `<video>` that is itself fullscreen, so the menu offers "Full
  screen with subtitles", which makes the player container fullscreen instead. When the user leaves fullscreen of the
  bare video, a toast offers that mode once. A fullscreen element inside a shadow root is resolved through that root.
- **New episode in the same element (FR-V9).** Signals: `src`/`currentSrc` change (blob URLs included), a pathname
  change (SPA, polled every second), and a duration jump (> 5 %, previous duration stable ≥ 10 s, position ≤ 5 s,
  new duration > 30 s). Title changes alone are ignored — sites rewrite titles constantly. If the source changed but
  the media key did not (the same page URL), the track is cleared with a "new video" toast and is not restored from
  the library, otherwise the previous episode's subtitles would come back.
- **Live checks.** `pnpm e2e live` also opens a local page that embeds Big Buck Bunny (CC-BY) from Vimeo: overlay
  mounted inside the cross-origin frame and lifted above the player's own UI, offset and Alt+L pressed on the parent page
  reached the frame, the parent did not scroll. The srt is passed from Node because the provider's CSP blocks fetches to
  localhost. The archive.org embed could not be checked: the connection is reset from this network.

## D-018 Custom-tag players and frames without a URL (2026-10-23)

The owner supplied a structure dump of a widespread commercial HTML5 player. `players/custom-tag-player.html` copies that
structure:

- the video sits in layers of an unknown element (`pjsdiv`);
- `<video preload="none" crossorigin="anonymous">` plays a `blob:` source;
- an empty `<iframe>` lies over the picture;
- the player handles keys on `document`, goes fullscreen on its own box, and switches episodes in the same `<video>`.

The extension still has no code for any particular player. The fixture runs in three variants: in the page, inside an
`<iframe>` with no `src` that the page builds from script, and inside a `srcdoc` iframe.

Found and fixed:

1. **Frames without a URL had no content script.** The content script now uses `match_about_blank`. Those frames have
   no URL or title of their own, so the media key and episode detection use the inherited base URL and the parent's
   title (`utils/page.ts`). The library entry belongs to the page, not to `about:blank`. Cost: the script now also
   starts in empty ad or utility frames. It reads settings and sends one message there; the UI stays lazy.
2. **Stale frame state after navigation broke hotkey forwarding** (intermittent). The `pagehide` report from the
   previous page does not always arrive, so the registry could still list the old top frame as the player. Hotkeys
   from the new top frame were then "forwarded" to itself and dropped. Every content script now announces its new
   document first, before anything awaits (`frames/get`). The background drops that frame's old entry, or the whole tab
   when it is the top frame.

Checked without changes: the overlay stays above the player's layers (no lift needed there), the site's own keys
(arrows) still work, our Space with a card open never reaches the site, the panel shows in the site's fullscreen, a
reload restores the track despite a new `blob:` URL, and a new episode resets the track.

Not covered:

- **MediaSource.** The fixture feeds a whole-file `blob:` rather than a MediaSource: there is no encoder here to make
  segments. The extension sees MediaSource only through `src`/`currentSrc`/`duration`, which this covers.
- **Live check.** No legal public page with this player was found without signing up. The player's vendor site shows
  only images of its skins.

## D-019 Final add-on id and signed self-distribution (2026-10-23)

For a permanent install in release Firefox the owner chose Mozilla signing on the unlisted channel (no store listing)
and the final id `whatchasay@rocksta.dev`. Mozilla binds the id to the owner's account at the first signing, and it can
never change afterwards. This replaces the placeholder from D-014. Data stored under the old id (settings, the AI key in
`storage.local`) does not carry over to the signed add-on; IndexedDB names are unaffected but live under the new
add-on's origin, so the library and cache start empty too.

`pnpm sign` (`scripts/sign.mjs`):

- builds the production zip and its source archive (the bundle is minified, so reviewers may ask for sources);
- runs `web-ext lint`;
- calls `web-ext sign --channel unlisted --upload-source-code`.

The API credentials come from the environment or a git-ignored `.env`. web-ext reads them from the environment, so they
never appear on a command line or in output. WXT's source archive does not follow `.gitignore`, so `.env*`, test media,
screenshots and reports are excluded explicitly in `wxt.config.ts`; this was checked by building with a dummy `.env`.

## D-020 YouTube adapter: the one site-specific exception (2026-12-19)

The owner decided that on YouTube the video's own captions should load by themselves (TZ 3.3 allowed
adapters for legal platforms only by such a decision). Everything stays generic elsewhere; the adapter
lives in `src/adapters/youtube/` and can be switched off in Sources.

- A MAIN-world content script (`youtube-bridge.content.ts`, YouTube hosts only) is needed because the
  player object and its network calls live in the page's world. It **observes** only: the caption list
  the player already has (`getPlayerResponse()`) and the caption files the player itself downloads
  (`/api/timedtext`, fetch and XHR). It never builds caption URLs or tokens; to get captions it calls
  the player's own `setOption('captions', 'track', …)`, which is what the CC button does.
- The content script validates every message (page scripts can forge them; they carry only public
  caption data) and prefers manual English, then automatic English, then any manual track.
- `json3` is parsed with real word timings from automatic captions (karaoke uses them), overlapping
  rolling lines are cut where the next begins; `srv3` XML is a fallback.
- YouTube's own caption layer is hidden by a CSS attribute while our panel is visible.
- A track the user chose (file, OpenSubtitles, page track) is never replaced.
- Risk: YouTube's internal API changes. The adapter fails quietly; all generic sources keep working.
- Live check (`pnpm e2e:chrome live-youtube`, Sintel on Blender's channel, 2026-12-19): the overlay
  mounts on the real player, the bridge reports 30 caption tracks, `setOption` makes the player request
  `/api/timedtext?…&lang=en&fmt=json3&pot=…`. Under WebDriver (`navigator.webdriver`) YouTube answers that
  request with HTTP 200 and an **empty body**, so caption _content_ cannot be checked automatically. The
  extension does not hide automation from the site (that would be evading bot detection); instead an
  empty answer is reported to the user ("YouTube returned no captions…") and the live test accepts
  either outcome. Loading real captions must be checked by hand in a normal browser profile. The
  content-script side is covered by `test/unit/youtube-client.test.ts` and `youtube.test.ts`.

## D-021 Chrome from the same code base (2026-12-19)

WXT builds both: `pnpm build` → `.output/chrome-mv3` and `.output/firefox-mv3`. The manifest is a
function of the browser: `browser_specific_settings` and the data-collection consent are Firefox-only;
Chrome gets `minimum_chrome_version: 116` and `match_origin_as_fallback` for opaque-origin frames.
The background is a service worker in Chrome; no background module touches the DOM (`DOMParser` is
used only in content scripts), streams keep the worker alive through the explain port. Closed shadow
roots are probed with `chrome.dom.openOrClosedShadowRoot` in Chrome (Firefox: the element property).
Chrome renders extension pages at `font-size: 75%`; `page.css` pins the size.

Found by the Chrome E2E run and fixed: Chrome keeps a selection inside the overlay's shadow root out of
`document.getSelection()`, so explaining a selected fragment never fired; `ShadowRoot.getSelection()` is
read first now. `runtime.openOptionsPage()` ignored the section and, under automation, opened nothing;
the background opens `options.html#<section>` with `tabs.create`. Chrome forbids setting `User-Agent` on
`fetch`, so OpenSubtitles also gets `X-User-Agent` (not yet checked against the live API, like the rest
of D-013). Fixture WAV files are 8 kHz: Chrome refuses WAV below 3 kHz.

E2E: `pnpm e2e:chrome` drives Chrome for Testing (`SE_FORCE_BROWSER_DOWNLOAD`), because branded
Chrome ignores `--load-extension` since 137. The E2E build carries a throw-away manifest `key` so the
extension id is fixed; store builds have no key. WebDriver can open `chrome-extension://` pages, so the
welcome, options and popup flows are tested in Chrome only (`scripts/e2e-ui.mjs`).

## D-022 Provider catalog (2026-12-19)

`src/core/ai/catalog.ts` is the single list of AI providers: links (sign-up, key page, download),
key format, badge, protocol (`gemini` / `openai` / `anthropic`) and model preferences. The manifest's
`host_permissions` come from it (fixed hosts only; local and custom hosts stay optional, requested on
the user's click). Adding a provider is one entry; a new wire protocol is one adapter.

- Connection check = list models + one tiny real request (first token only), so key, model and
  streaming are proven together and the latency is shown.
- Models are auto-picked by preference rules (newest matching version wins) and can be changed.
- A pasted key is recognised by its prefix (`AIza`, `sk-ant-`, `sk-or-`, `gsk_`, `xai-`, `sk-`).
- OpenRouter can be connected by PKCE sign-in (`identity.launchWebAuthFlow`). Not yet tried against
  the live service: if it rejects the extension redirect URL, the manual key path remains.
- Settings and secrets migrate from the old `gemini` / `openai-compat` layout on read
  (`migrateLegacySettings`, `migrateLegacySecrets`); the old OpenAI-compatible key goes to the provider
  its format names, else to the provider the old base URL matched, else to "custom".
- New error codes: `no-credits` (402) and `bad-model` (404 / "model not found").

## D-023 "Ink & Highlighter" (2026-12-19)

The brand is black and white (a face drawn with lines). The one accent is a text-highlighter yellow,
always under dark ink, never as text colour: the product's gesture is "highlight what you did not get".
It marks the explained words, saved phrases (a thin underline), the next step's button, the active
provider and focus rings. Errors stay red. The old pink `#ff375f` from TZ 7.2 is gone. Pages follow the
theme from settings (`data-theme`). Subtitles get a background setting (glass, shadow only, solid).
No emoji in the UI; provider tiles are monograms in the provider's colour (Gemini: its star).

## D-024 Spaced repetition (2026-12-19)

IndexedDB version 2 adds `srs` to phrases and a `byDue` index; the upgrade makes old phrases due at
once. Scheduling is a small SM-2 variant (`review.ts`, pure, tested): Forgot → 10 min, Hard ×1.2,
Got it 1 d → 3 d → × ease, Easy 4 d / × ease × 1.3; ease ≥ 1.3, interval ≤ 365 d. New phrases are due
at once so the first review can follow the episode. The toolbar badge shows the due count.
Saved phrases keep a link to the scene: YouTube's `t=`, elsewhere `#wsay-t=<s>`, which the content
script turns into a seek once per document.

## D-025 Design 2: one mascot, Nunito, raspberry, real logos, bottom subtitles (2026-12-19)

The owner rejected the first 2.0 look. What changed and why:

- **Mascot.** The resting face is symmetric (two brows, two dots); curling the right brow into "?"
  is one state, the logo is that state frozen. Seven moods are four cubic strokes each, so any mood
  morphs into any other (`ui/brand/mascot-shapes.ts`, `morph.ts`, `Mascot.svelte`). **One animated
  mascot per screen, at most two faces in view** (owner's rule): welcome has a single mascot that
  reacts to every step; the overlay's only mascot is the launcher; logos elsewhere are static.
- **Type and colour.** Nunito (OFL, bundled woff2) everywhere, the wordmark in Nunito ExtraBold as
  outlines (`scripts/gen-brand.mjs`). Accent raspberry #FF3D71 with dark text on it (white fails AA
  for small text). The overlay registers the font on the page under a unique name with the FontFace
  API; `fonts/*.woff2` are web-accessible (`use_dynamic_url` in Chrome). On a site whose CSP blocks it,
  the overlay falls back to system fonts.
- **Provider logos** come from Lobe Icons (`@lobehub/icons-static-svg`, MIT), generated into
  `ProviderLogo.svelte` so mono logos follow the theme. They are used only to name the provider.
- **Subtitles.** The default layout is now bottom centre, like ordinary subtitles, on soft boxes that
  hug the words; hover underlines, click or select explains. The side panel remains an option. The
  per-word karaoke fill is gone: interpolated timing never matched real speech. While our subtitles
  show, the page's showing caption tracks are set to hidden and restored afterwards
  (`panel.hideSiteCaptions`, default on). E2E builds default to the side layout because most
  scenarios were written for it; `m5-bottom-subtitles` covers the new default.
- **Logo frame.** The frame now includes half the stroke and the dots' radius (x 24…104, y 22…86),
  so the top of the "?" is no longer cut.
- **Test bench.** `pnpm try` opens Chrome for Testing (a normal browser, not WebDriver) with a fresh
  profile and the production build, serves `test/fixtures/try.html` with test videos and runs the mock
  AI, so a first-time user's path can be tried by hand.

## D-026 — "I just want to watch with subtitles": simpler menu, mascot dialogue, film context

2026-12-19. Owner feedback: the video menu was inconvenient, the key did not connect, the levels were
unexplained, OpenSubtitles was missing from setup, the copy was jargon and the design was generic.

- **Gemini connection.** `AQ.` keys are recognised. "Connected" now means a check passed and a model
  was saved, not that a key is stored. Each model is pinged for at most 12 s; on overload (503, 429,
  timeout) the next of up to four candidate models is tried, and those become the explanation's
  backup models. If every model is busy, the key is still saved and the user is told it works but
  Google is busy.
- **Video menu.** Three blocks: what is playing, the subtitles (on/off and "other subtitles"), and
  "text out of sync?" with Earlier/Later and "Match by sound". A page's own English track is turned
  on automatically.
- **Match by sound.** On a button, with a one-time consent: 20 s of the video's audio go to Gemini
  for transcription and the offset is the median of matched lines. Without a Gemini key the button
  says so.
- **Level guidance.** The prompt (v3) gives each CEFR level its own style rule (`LEVEL_STYLE` in
  `src/core/ai/prompt.ts`). Setup and Settings show a fixed example, "Break a leg!" at the chosen
  level and language, so the choice is concrete.
- **Film context.** The model is told to use what it knows about the show. A YouTube video sends
  its channel and the start of its description as the synopsis. Other sites send their
  `og:description`.
- **OpenSubtitles** is setup step 3, optional: sign up, create a consumer, paste the key, check.
  Its hosts are granted at install so the step needs no extra permission prompt.
- **Mascot dialogue.** The mascot explains each step in one line inside a comic speech bubble
  (`Speech.svelte`) instead of paragraphs; when a key field has focus it turns away with its eyes
  shut ("I'm not peeking"). Sheets get a hard offset shadow, headings a raspberry marker stroke, and
  the explanation card is a bubble whose tail points at the phrase (floating-ui `arrow`).
- **Fewer settings.** Options has four tabs: AI, Review, Phrases, Settings. Shortcuts and data are
  folded under "More". Old links such as `#look` still land on their section.
- **Plain copy.** Overlay messages and errors are rewritten for people who do not know what a
  provider or a model is ("The AI asks to wait", "I'm not connected to an AI yet").

## D-027 — Player-drawn subtitles, free-tier limits, no level, a quieter mascot

2026-12-19. Owner feedback: no title or subtitles on an hdrezka page although its player has both,
the AI with a free Gemini key "does not work at all", two sets of subtitles on top of each other,
the level choice looked like an idea for its own sake, and the mascot talked too much.

- **Subtitle files a player downloaded.** Players such as Playerjs (hdrezka's embed on cinemar.cc)
  fetch `.vtt`/`.srt` files and draw the text themselves, so the video has no text tracks. The
  overlay reads the frame's resource timing list (plus a `PerformanceObserver`, because ad-heavy
  pages fill the 250-entry buffer) and offers those files next to the page's text tracks
  (`src/core/player/page-files.ts`). The file is read again from the same frame: no permission, no
  interception, nothing sent anywhere. Thumbnail sprites (`/preview/…`, cues naming images) and
  stream segments are left out.
- **The English file next door.** Such players load the local-language file first and the English
  one only when it is picked in their menu. A file named with a language code (`…/rus.vtt`,
  `…_ru.srt`) is tried with the English code in the same place; if it parses, it is offered and
  switched on. Only English (or a text track without a language) is ever switched on by itself.
- **Hiding the player's own captions.** A text block over the lower part of the video whose text
  changes at least twice during playback, holds no controls and is not a clock counts as captions;
  it is hidden with `visibility: hidden` while our subtitles show and given back afterwards
  (`src/core/player/site-captions.ts`). Text tracks are still set to `hidden` as before.
- **The film's title from the main page.** A player in an embedded frame only knows its own page
  ("Cinemar"). The frame asks the background, which asks the tab's top frame for `og:title`/`<h1>`,
  an original title shown beside it (`itemprop=alternativeHeadline`, `*origtitle*` classes) and the
  description. The original title goes to the model as the title, the translated one into the notes.
- **Free Gemini limits.** On a free key (seen 2026-12) the flash models allow about 20 requests a
  day each, and `gemini-2.5-*` answer 404 to new keys; the connection checks themselves used the
  quota up. Flash-lite answers in about a second and its quota lasts, so it is now the first choice;
  flash stays as backup. A 429 whose quota is counted per day becomes the error `day-limit`: the
  model is remembered as spent until the quota resets (`src/core/ai/model-limits.ts`) and the next
  one is asked at once. If all are spent, the user is told today's free requests are used up.
- **Echoed format line.** Small models sometimes copy the output template, `<explanation: …>`. The
  template no longer uses angle brackets (prompt v4) and the parser drops such a wrapper.
- **No English level.** The difference between levels was barely visible in answers and the choice
  cost a setup step. The setting, the setup step and the prompt variable are gone; the prompt always
  asks for plain everyday words, the meaning first, and tone only when it matters. The language of
  explanations stays in Settings.
- **A quieter mascot.** It speaks only when something happens (a key field gets focus, a check runs
  or fails, the demo answers, the popup needs an action); otherwise it stays silent. In Settings it
  no longer floats in the provider card's corner: it appears beside the Check button in its own
  bubble, saying how the check went.
- **Subtitle boxes.** A long row wraps inside its box; the line height is now taller than the font's
  box so the translucent boxes of wrapped parts no longer overlap into a darker band. While the
  pointer moves over the video or playback is paused, the subtitles step up out of the way of the
  player's control bar.

## D-028 — A silent mascot, a one-page start, advanced settings on request

2026-12-19. Owner feedback: the mascot does not need words ("I'm not peeking" can be shown, not
said); the interface should be calmer; advanced features only when the user wants them; the start
must be as simple as possible.

- **The mascot does not talk.** The speech-bubble component is gone. On the first-run page the
  mascot only changes its face: it looks away with its eyes shut while a key field has focus,
  thinks during a check, is glad or upset after it, and reacts to the demo. In Settings a small face
  sits beside the plain check result. The popup has no mascot lines; one plain hint appears only
  when there is no video or the player cannot be reached.
- **One-page start.** No stepper and no Next/Back: "Get a key" (opens AI Studio) and "Paste the key
  here" (a paste checks it at once). Once connected, the same page shows the demo scene, a link to
  YouTube and three keys in one line. Another AI and OpenSubtitles are folded away.
- **Settings.** In view: the language of explanations, and subtitle size and position with a
  preview. Everything else (layout, offset, text background, hiding site captions, theme and
  interface language, context, subtitle sources, shortcuts, data) is under "More settings", which
  unfolds by itself when a link points into it.
- **Video menu.** Subtitles first; what is playing, timing, layout and video choice are under
  "More".
- **Calmer look.** Thin outlines, no ledge under buttons, no hard offset shadows, no marker strokes;
  the explanation card has a hairline border and a soft shadow. Raspberry stays for the one main
  button and the explained words.
- Unused interface strings from earlier versions were removed.

## D-029 — First run in steps with an animated how-to; translation first; spoiler guard

2026-12-19. Owner feedback: the one-page start mixed a Gemini block with another Gemini card below
it, so it was unclear where the key goes; a short video should show where to get a key; an
explanation gave away a twist; explanations did not always translate the phrase.

- **Three steps.** 1) Choose an AI: Gemini as one large card marked "Recommended · free", the others
  in a calm grid with their logos and price badges. 2) Key: the animated how-to, then the chosen
  provider's own card (the hub in a `single` mode without its list or repeated header). 3) Try:
  the demo, YouTube, keys, and OpenSubtitles folded away. Steps slide in; reduced motion turns that
  off.
- **Animated how-to** (`KeyGuide.svelte`): four scenes drawn in our own style, not screenshots of
  provider sites: sign in on the provider's host, press its create-key button (label per provider,
  `keyButton` in the catalog), copy the key, paste it into WhatchaSay. Plays once (about 13 s) with
  a pointer and clicks, can be paused, replayed or stepped through the chapter list beside it; with
  reduced motion the scenes are still frames. Local servers have no key and skip it.
- **Translation first** (prompt v5): every answer opens with the selected words in bold, a dash and
  a natural translation (or a plain English paraphrase), then at most a couple of sentences.
- **Spoilers.** "Only the past" is now the default (existing installs get it switched on once), so
  the model never sees later lines. The prompt says where in the video the line is (`POSITION`) and
  forbids revealing what something turns out to be, twists or endings, even from its own knowledge
  of the show.
- **hdrezka, "The Social Network".** Not ours to fix: in that player the film has only Russian
  voice-overs, no original track and no subtitles; no subtitle file is ever loaded. Titles that do
  offer "English (Original)" work as before.

## D-030 — Demo with bottom subtitles; the card closes on a click outside; free limits and sign-in

2026-12-19.

- **Demo scene** looks like the real thing: a 16:9 frame, one line at the bottom centre in our
  subtitle style, the card above the phrase with a tail; lines step with ‹ ›. A click elsewhere or
  Esc closes the card.
- **Card on a video** closes on a pointer-down anywhere outside it. A click on a subtitle line opens
  the next explanation instead; playback is left alone (a click on the video lets the player resume).
- **Free limits (research, December 2026; third-party reports, Google does not publish them):**
  Gemini free keys allow about 20 requests a day per flash model and about 500 a day per flash-lite
  model (3.5 and 3.1 each), so with lite first and the other lite as backup about 1,000 a day.
  Groq: about 1,000 requests and 200,000 tokens a day per model (tokens bind first with our
  context). OpenRouter free models: 50 a day, 1,000 after a one-time $10 purchase. Mistral's free
  Experiment plan: about 1 request a second and 1B tokens a month, phone verification, prompts may
  be used for training. Chrome's built-in Gemini Nano: free and unlimited on the device, no account,
  Chrome 138+ for extensions, needs a GPU with more than 4 GB or 16 GB RAM, and 22 GB free disk.
- **Sign-in instead of keys:** OpenRouter's PKCE sign-in is already supported. Google has no
  documented per-user sign-in for the Gemini API without a Cloud project. "Sign in with ChatGPT"
  lets Plus/Pro users spend their plan in partner apps; commercial apps must apply. Grok sign-in
  works only for SuperGrok / X Premium+ through xAI's own login, without a published partner
  program.

## D-031 — Word for word, then the meaning; "More" with examples; Anki export

2026-12-19. Owner request: show the literal translation first and then what the phrase really
means; skip the full explanation when a word simply translates (but translate it for this
context); think about "Tell me more"; export word, meaning and translation to Anki nicely.

- **Answer shape (prompt v6).** `@@LITERAL:` (word for word, "-" when it adds nothing) and
  `@@MEANING:` (a natural translation right for this scene) come first, then at most a couple of
  sentences of why, then the meta lines. A literal phrase gets no explanation. The parser reports
  the two lines as soon as they arrive (message `fields`), so the card shows the translation before
  the explanation streams; a word-for-word line the meaning already contains is dropped. Answers in
  the old shape still parse as plain text.
- **Card.** The phrase, a muted "word for word: «…»" when it differs, the meaning large, then the
  explanation. For TYPE literal the explanation is hidden once the meaning is there.
- **"More"** stays: it asks again in the detailed mode, which now adds how else the phrase is used,
  register or origin, and two example sentences with translations (`@@EXAMPLE:`), shown under the
  explanation and saved with the phrase.
- **Saved phrases** keep the meaning, the word-for-word line and examples; Review shows the meaning
  first.
- **Anki.** "Send to Anki" talks to Anki desktop through the AnkiConnect add-on (the first time Anki
  asks to allow the connection): it creates a "WhatchaSay" deck and note type with fields Phrase,
  Meaning, Literal, Explanation, Context, Examples, Source and a styled template (light and night
  mode), and skips phrases already in the deck. "Download a file for Anki" writes a tab-separated
  file whose header lines (Anki 2.1.55+) set the deck, the Basic note type, HTML and tags, so File →
  Import needs no field mapping; its cards carry inline styles. CSV stays as a small extra button.

## D-032 — One question mark in the logo

2026-12-19. Owner request: move the mascot's face after "WhatchaSay" and drop the "?" so the logo
does not show two question marks.

- The wordmark is "WhatchaSay" (no "?"), followed by the mascot's face in its "?" pose; its curled
  brow and the eye below it are the name's only question mark.
- Set right next to the word at letter size, the face read as punctuation ("-.?"). It is now 1.25×
  the cap height, set apart by about a third of it, with the eyes just above the baseline. In colour
  versions the word is raspberry and the face takes the text colour of the background (black on
  light, white on dark), so the two never merge; one-colour files draw both in one colour.
- `Logo.svelte` is used everywhere the name appears (welcome, settings, popup, the key guide);
  `brand/logo-horizontal-color*.svg` are the main files, `-black`/`-white` the one-colour ones.
  The unused animated wordmark component was removed.

## D-033 — Store name and summary from `_locales`

2026-12-20. Owner request: a Russian listing in the Chrome Web Store.

- The store builds a listing page per language only from the package's own translations, so the
  manifest's `name` and `description` are `__MSG_…__` keys with
  `default_locale: 'en'`, and `public/_locales/{en,ru}/messages.json` hold them (WXT copies `public/`
  as is). Firefox reads the same files.
- The name stays "WhatchaSay?" in both languages; the summaries are the ones written for the store
  (store/chrome-web-store.md), each within the 132-character limit.
- The README GIFs (`docs/media`, about 22 MB) are left out of the source archive for Mozilla.
- The extension's own interface language is unchanged: it follows the setting in Options
  (`uiLang`), not the browser's language.

## D-034 — Page files: read like the player, pick only the current video's

2026-12-20. Owner feedback (Firefox): on a Sopranos site the overlay said "These subtitles won't
open" while the player showed them; on hdrezka (Gravity Falls) changing the voice-over sometimes
left "No subtitles yet".

- **Reading a file again.** It was fetched with cookies (`credentials: 'include'`). A subtitle server
  on another host that answers `Access-Control-Allow-Origin: *`, or names the page's origin without
  `Access-Control-Allow-Credentials`, refuses that, although the player's own XHR (cookies only to its
  origin) worked. It is now read without cookies first and with them only after a refusal. Checked in
  Firefox on a local two-origin page: before, both kinds of server refused; after, both work.
- **No request loop.** A failed automatic read was retried on the next resource event, and the read
  itself is such an event: about 4,600 requests in 8 s against a refusing server. Only text tracks
  (whose cues may arrive late) are retried now; a file is tried once per video.
- **Changing the voice-over or episode.** The player keeps its `<video>`, sets a new stream and
  fetches `…/<folder>/rus.vtt` from another folder. Three things went wrong: the 300 ms restore after
  a source change could wipe a file switched on in between, and the "already tried" mark (by list
  position) kept it from coming back; the English file was looked for only while no English file was
  listed at all, so an earlier voice-over's one stopped the search; and the newest English file in
  the list could be an earlier voice-over's, whose cut is longer (21:09 against 20:16). Now nothing
  is switched on until that restore has run, "tried" is per file and cleared on a new source, the
  English neighbour is looked for folder by folder, and only files of the current video count: those
  downloaded since the source changed, or in the folder of the newest file (the player may show a
  preroll in another `<video>` first). Files are listed by their latest download.
- Not checked live: the Sopranos site shows a "are you human" check to automated browsers.
