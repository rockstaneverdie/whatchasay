# Firefox Add-ons (AMO) listing — WhatchaSay?

Upload `.output/whatchasay-<version>-firefox.zip` and, as source code, `.output/whatchasay-<version>-sources.zip`
(both from `pnpm zip:firefox`). Developer Hub: https://addons.mozilla.org/developers/ → Submit a New Add-on →
**On this site** (listed). The add-on id is `whatchasay@rocksta.dev` (final, D-019); every upload needs a new
`version`. Texts shared with the Chrome listing (summary, descriptions) are in
[chrome-web-store.md](chrome-web-store.md); the name and summary come from `public/_locales` per language.

## Fields

| field            | value                                                                                    |
| ---------------- | ---------------------------------------------------------------------------------------- |
| Compatibility    | Firefox (desktop). Leave Firefox for Android unticked: the overlay is built for desktop. |
| Source code      | Yes → `whatchasay-<version>-sources.zip` (the bundle is minified by WXT/Vite)            |
| URL slug         | `whatchasay`                                                                             |
| Categories       | Language Support; Photos, Music & Videos                                                 |
| Support website  | https://github.com/rockstaneverdie/whatchasay/issues                                     |
| Homepage         | https://github.com/rockstaneverdie/whatchasay                                            |
| License          | MIT                                                                                      |
| Privacy policy   | yes: paste the text of [docs/privacy.md](../docs/privacy.md)                             |
| Requires payment | no (the user brings an AI key; Google Gemini has a free tier)                            |
| Screenshots      | `store/screenshots/1-…5-….png` (1280×800)                                                |
| Russian page     | Edit Product Page → language menu → Русский: description from chrome-web-store.md (RU)   |

## Notes to reviewer

```
WhatchaSay? shows subtitles over HTML5 videos and explains a clicked word or line with an AI provider that
the user connects with their own API key. There is no developer server, account or analytics.

How to test:
1. Install. The welcome page opens: choose Google Gemini and paste an API key (free at
   https://aistudio.google.com/apikey), or any other listed provider.
2. Open a page with a video and subtitles, e.g. https://commons.wikimedia.org/wiki/File:Sintel_movie_4K.webm
   (or load a .srt/.vtt file from the panel).
3. Click a word in the subtitles: the video pauses and a card explains it. Space resumes, S saves the phrase.

Data: declared as websiteContent. Subtitle text, the selected words and the page title are sent only to the
AI provider the user configured, only when the user asks for an explanation. Keys stay in local storage.

Host access: the content script runs on all sites because it must find the video on any page the user
watches; it does nothing on pages without a video.

Build from source (the uploaded source archive is the whole project):
  Node.js 24, pnpm 12
  pnpm install
  pnpm build:firefox        → .output/firefox-mv3 (identical to the uploaded package)

The two UNSAFE_VAR_ASSIGNMENT lint warnings are in Svelte's runtime, which builds element templates from
strings fixed at compile time (template.innerHTML in the bundled framework code); the extension's own source
does not use innerHTML.
```
