# Motion: GIFs for the README and promos

Four short loops, each in English and Russian:

| file                      | length | what it shows                                                                                 |
| ------------------------- | ------ | --------------------------------------------------------------------------------------------- |
| `docs/media/hero-*.gif`   | 10 s   | click a word in a subtitle → the video pauses → the card explains the idiom → S saves → Space |
| `docs/media/review-*.gif` | 10 s   | a saved phrase comes back for review, “Got it”, then My phrases → Send to Anki                |
| `docs/media/setup-*.gif`  | 6.4 s  | paste any key: the hub recognises a Groq key, selects Groq and checks it by itself            |
| `docs/media/promo-*.gif`  | 17 s   | the ad: select → means / why / here → the card → save, review, Anki → your AI → the logo      |

GIFs are 960×540 at 25 fps; both languages are kept in git (`*-en.gif` in README.md, `*-ru.gif` in README.ru.md). Masters for video sites (1920×1080, 50 fps, H.264, Rec.709) are written to
`.output/motion/*.mp4` and are not kept in git.

## Rebuild

```sh
pnpm tsx brand/motion/gen-data.ts          # only after the mascot, wordmark or provider logos change
node brand/motion/render.mjs hero en       # scene: hero | review | setup | promo; lang: en | ru
node brand/motion/render.mjs promo ru --stills 2.5,6.7   # PNG stills to .output/motion/stills
```

Needs ffmpeg on PATH and Chrome for Testing (Selenium Manager fetches it, as for `pnpm try`).
Open `brand/motion/stage.html?scene=promo&lang=en&t=6.7` in a browser to look at one frame.

## How it is made

`stage.html` is a 960×540 page; each scene in `scenes/` is a pure function of time (`render(t)`), so
`render.mjs` steps through frames in headless Chrome at 2× scale and pipes them to ffmpeg. The overlay,
card, review and provider screens are rebuilt from the extension's own markup and styles
(`src/ui/*.svelte`, `src/entrypoints/options/*`, `src/ui/pages/ProviderHub.svelte`) with its strings
from `src/i18n`. The mascot poses and morph, the wordmark outlines and the provider logos come from
`src/ui/brand` and `@lobehub/icons-static-svg` (MIT) through `gen-data.ts`.

What is staged, not captured: the “film” is an abstract out-of-focus plate drawn on a canvas, the show
(“Maple Street”), its lines and the explanations are invented, the AI answers and the Anki result are
shown as the product shows them but no request is made. The key in `setup` is a placeholder
(`gsk_EXAMPLE…`). The pointer and the key caps (S, Space, Ctrl + V) are annotations.
