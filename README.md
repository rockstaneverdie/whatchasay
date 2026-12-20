# WhatchaSay?

**English** | [Русский](README.ru.md)

![Click a word in the subtitles: the video pauses and a card explains what it means in this scene](docs/media/hero-en.gif)

Chrome and Firefox extension for learning English from films, series and YouTube. Subtitles sit at the bottom of any
HTML5 `<video>` like ordinary ones; click a word or a line (or select a fragment) and the video pauses while a short
card shows the **word-for-word translation, what it really means in this scene, and why** — slang, idioms, wordplay,
references, without spoilers. Space continues, S saves the phrase. Saved phrases come back for spaced review with a
link to the scene and go to Anki in one click. Subtitles switch on by themselves on YouTube and in many players.

**It knows what you're watching.** The AI gets the title of the film or episode and the subtitles around the line, so
the answer is about this scene, not a dictionary entry. Here it is on Sintel, recorded with a real Gemini answer: the
title and the line before end up in the explanation.

![On Sintel: the card explains "kindred"; the title and the line before light up in the answer](docs/media/context-en.gif)

First run: choose an AI (free Google Gemini key in a minute, or OpenRouter, Groq, OpenAI, Anthropic, DeepSeek,
Mistral, xAI, Ollama, LM Studio, any OpenAI-compatible server), get the key with a short animated guide, try a demo
scene.

| Saved phrases come back for review and go to Anki                                 | Paste any key: the provider is recognised and checked                                  |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| ![Review a saved phrase, then send all phrases to Anki](docs/media/review-en.gif) | ![Paste a key, the extension picks the provider and connects](docs/media/setup-en.gif) |

<details>
<summary>The 17-second promo</summary>

![WhatchaSay promo: select a phrase, see what it means and why, save it, review it, send it to Anki](docs/media/promo-en.gif)

</details>

Russian versions are in [README.ru.md](README.ru.md). These clips, the promo and a 39-second film with music (the
extension on three open films) are rebuilt from [brand/motion](brand/motion/README.md).

**Licence: MIT** — use it, change it, ship your own version; see [LICENSE](LICENSE) and
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Changes: [CHANGELOG.md](CHANGELOG.md).

Spec: [docs/TZ.md](docs/TZ.md) · decisions: [docs/decisions.md](docs/decisions.md) · ideas parked:
[docs/proposals.md](docs/proposals.md) · privacy: [docs/privacy.md](docs/privacy.md) · Chrome Web Store listing:
[store/chrome-web-store.md](store/chrome-web-store.md).

## Requirements

- Node.js 24, pnpm 12, Chrome ≥ 116 or Firefox ≥ 140 (desktop).

## Commands

| command                         | what it does                                                                                            |
| ------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `pnpm install`                  | dependencies (+ `wxt prepare`)                                                                          |
| `pnpm dev` / `pnpm dev:firefox` | dev build with reload in Chrome / Firefox                                                               |
| `pnpm build`                    | production builds → `.output/chrome-mv3` and `.output/firefox-mv3`                                      |
| `pnpm zip`                      | `.output/whatchasay-<version>-chrome.zip` and `-firefox.zip` (store uploads)                            |
| `pnpm sign`                     | signs with Mozilla (unlisted) for a permanent install, see below                                        |
| `pnpm lint`                     | ESLint + Prettier check + svelte-check                                                                  |
| `pnpm test`                     | Vitest unit and component tests                                                                         |
| `pnpm web-ext:lint`             | `web-ext lint` on the production build                                                                  |
| `pnpm fixtures:media`           | generates test media (`test/fixtures/media`, not in git)                                                |
| `pnpm fixtures`                 | serves `test/fixtures` on http://localhost:5555                                                         |
| `pnpm web-ext:run`              | opens Firefox with the built extension on the fixture player (run `pnpm fixtures` too)                  |
| `pnpm e2e [prefix…]`            | builds the e2e variant and runs WebDriver scenarios in real Firefox, screenshots in `.e2e/`             |
| `pnpm e2e:chrome`               | the same in Chrome for Testing, plus the welcome/options/popup flows (`ui-*`)                           |
| `pnpm e2e m4b`                  | third-party player scenarios: cross-origin iframe, shadow DOM, layers, fullscreen, episodes             |
| `pnpm e2e live`                 | live checks on legal sites (Commons Sintel, Vimeo/archive.org embeds, CC-BY); needs internet            |
| `pnpm eval`                     | prompt quality eval, see below                                                                          |
| `pnpm motion <scene> <lang>`    | rebuilds the GIFs and videos in `brand/motion` (`hero`, `review`, `setup`, `promo`, `film`; `en`, `ru`) |

## Trying it

**Fastest: `pnpm try`.** Opens Chrome for Testing with a brand-new profile and the extension installed, as
a first-time user gets it (the welcome page opens by itself), plus a page of test videos at
http://localhost:5555/try.html and a mock AI at http://localhost:5556/v1 (models `ok`, `scene`) for testing without
a key. Every run starts clean; `pnpm try --keep` keeps the profile in `.try-profile`. Close the window to stop.

**Chrome:** `pnpm build:chrome`, open `chrome://extensions`, turn on Developer mode, **Load unpacked** →
`.output/chrome-mv3`. The welcome page opens by itself.

**Firefox:** `pnpm build:firefox`, then `about:debugging` → This Firefox → Load Temporary Add-on → any file in
`.output/firefox-mv3` (or `pnpm sign` for a permanent install, below).

Local fixture player: `pnpm fixtures:media`, then `pnpm fixtures` and open http://localhost:5555/player.html; drop
`test/fixtures/sample.srt` onto the video and click a word.

Hotkeys (configurable): `Alt+L` panel, `E` explain current line, `S` save the open explanation, `R` replay line,
`[` / `]` offset ±100 ms (Shift: ±1 s). Space continues, Esc closes the card.

## Manual checks before a release

What automation cannot cover (see docs/decisions.md):

1. Fresh Chrome profile → load `.output/chrome-mv3` → the welcome page opens.
2. Choose Google Gemini → **Получить ключ** → create a key → paste it: “Подключено · gemini-…-flash-lite · ответ за … с”.
3. Open a YouTube video with English captions in a normal (not automated) window: the panel fills by
   itself and YouTube’s own captions hide. Under WebDriver YouTube returns empty captions (D-020).
4. Click a word → the card explains it; **S** saves it; the toolbar badge shows 1; Review → “К сцене”
   opens the video at that moment.
5. **Войти через OpenRouter**: if OpenRouter rejects the extension redirect URL, note it (D-022).
6. Repeat 1–4 in Firefox with `.output/firefox-mv3`.

## Permanent install (signed)

A release Firefox keeps only add-ons signed by Mozilla. Self-distribution (unlisted) needs no store listing:

1. Sign in at addons.mozilla.org, open **Tools → Manage API Keys**
   (https://addons.mozilla.org/developers/addon/api/key/) and generate credentials.
2. Put them into `.env` in the project root (git-ignored, left out of the source archive):
   ```
   WEB_EXT_API_KEY=user:12345:67
   WEB_EXT_API_SECRET=…
   ```
3. `pnpm sign` builds, lints, uploads the add-on and its source archive, and waits for the automatic review
   (usually minutes). The signed `.xpi` lands in `web-ext-artifacts/`.
4. Remove a temporary copy from `about:debugging` if one is loaded, then drag the `.xpi` into Firefox (or
   `about:addons` → ⚙ → Install Add-on From File) and confirm.

Each signed build needs a new `version` in `package.json`. Updates install the same way over the old one.

## Layout

```
src/
  entrypoints/   background.ts, content.ts, youtube-bridge.content.ts, welcome/, options/, popup/, upload/
  core/
    subtitles/   decode, parse (SRT/VTT), normalize, word-timing, media-info, track
    player/      find-video, video-watcher, clock (active cue), hotkeys, page-tracks
    ai/          catalog (all providers), connection (check, model pick), providers, provider-{gemini,openai-compat,
                 anthropic}, oauth, types, prompt, context, sse, response-parser, queue, explain-service, cache-key
    storage/     settings, secrets, idb, library, cache, phrases, review (spaced repetition), expr
    messaging/   typed content ↔ background messages, router
  adapters/      youtube/ (the one site-specific piece: MAIN-world bridge, json3 parser, client)
  ui/            Overlay, Panel, Line, Card, Launcher, MediaForm, Toast, CompactBar, host (shadow DOM), app
  i18n/          ru.json, en.json (overlay), pages.ts (options/popup)
test/            unit + component tests, fixtures (all texts are invented)
eval/            cases.json (43 invented cases), run.ts
scripts/         fixture server/media, mock AI server, WebDriver E2E
brand/           logo, mascot, icons; motion/ — the GIF and film scenes, renderer, recording and score
```

## Privacy

No telemetry, no server of our own. API keys live in `browser.storage.local` and are only read by the background. When
you ask for an explanation, the chosen AI provider receives the show info, the subtitle text up to that line (or a
window of it) and the selected words. Video is never sent; about 20 s of audio go to Gemini only when you press
"Match by sound". Full policy: [docs/privacy.md](docs/privacy.md).

## Contributing

Issues and pull requests are welcome. Before a pull request: `pnpm lint` and `pnpm test` must pass; for anything that
touches the overlay or the pages, run `pnpm e2e:chrome` (and `pnpm e2e` for Firefox). Design and product decisions are
logged in [docs/decisions.md](docs/decisions.md) — add an entry when you change behaviour. Keep test texts invented
(no copyrighted dialogue).

## Licence

[MIT](LICENSE). Bundled fonts and icons keep their own licences, listed in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Eval

```
GEMINI_API_KEY=… pnpm eval                 # Gemini, default model
EVAL_PROVIDER=openai OPENAI_BASE_URL=http://localhost:11434/v1 OPENAI_MODEL=llama3.2 pnpm eval
pnpm eval --mock                           # pipeline dry run, no network
```

Prints a table (format kept, length, no spoiler/injection leak, type, confidence) and writes `eval/reports/<time>.md`
with every answer next to the expected gist for manual review.
