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

## The YouTube film

`scene film` tells the promo's story slower, with three more chapters: the card switching its
explanation language; a real recording on Sintel that shows what the AI is given (the film's title and
the line before) and which words of its answer came from it; the extension on two more open films. It
ends on the mascot looking left, right, then into the lens, with the brow curling into the “?”.
39 s at 1920×1080, 60 fps, scored. Output: `.output/motion/whatchasay-film-{en,ru}.mp4`
(not in git), ready for YouTube and for the store's “promo video” field (a YouTube link).

```sh
node brand/motion/render.mjs film en --fps 60 --no-gif   # picture → .output/motion/film-en.mp4
python brand/motion/score.py en                          # music + effects → whatchasay-film-en.mp4
```

**The montage is a real recording.** `capture.mjs` opens Chrome for Testing with the E2E build and a
persistent profile (`.output/motion/rec-profile`), where you connect your own AI once (the script never
touches keys; then create `.output/motion/rec/ready`). For each film it drops the subtitle file on the
video, steps through the line frame by frame, clicks the word with the real pointer and screenshots the
card while the AI thinks and when it has answered; the answers in the film are Gemini's, unedited. In
the film the wait for the answer is shortened, and the pointer is drawn over the recording.

| clip (`.output/motion/clips/`)        | source (Wikimedia Commons, 1080p transcode, 9 s)                      | licence   |
| ------------------------------------- | --------------------------------------------------------------------- | --------- |
| `tos/` from 0:28, subtitles from 0:28 | Tears of Steel (2012), © Blender Foundation, mango.blender.org        | CC BY 3.0 |
| `sintel/` from 2:15                   | Sintel (2010), © Blender Foundation, durian.blender.org               | CC BY 3.0 |
| `ed/` from 4:29                       | Elephants Dream (2006), Orange Open Movie Project, Blender Foundation | CC BY 2.5 |

The subtitles are the English tracks of the same files on Commons (`TimedText:<file>.en.srt`), shifted to
the clip.

`score.py` uses `stage.py` from the Cinetic skill (`CINETIC_SCRIPTS` points at its `scripts/` folder)
and expects the audio in `.output/motion/audio/` (not in git):

| file                       | source                                                                                     | licence                     |
| -------------------------- | ------------------------------------------------------------------------------------------ | --------------------------- |
| `rainbows/sb_rainbows.mp3` | “Rainbows” by Scott Buckley, https://www.scottbuckley.com.au/library/rainbows/             | CC BY 4.0 — credit required |
| `kenney/x/Audio/*.ogg`     | Interface Sounds by Kenney, https://kenney.nl/assets/interface-sounds (OpenGameArt mirror) | CC0                         |
| `whoosh/1800.wav`          | “Whoosh 7” by Joseph Sardin, https://bigsoundbank.com/whoosh-7-s1800.html                  | CC0                         |

The music is edited: the piano intro (bars 2–4, then all eight bars again) carries the story until the
bass entrance lands on the raspberry flood (film 22.0 s); at film 32.0 s a cut to the outro (98.86 s)
brings the quiet piano pulse under the mascot. The recording stops dead at 113.2 s, so the film never
reaches it: the music fades from 35.9 s into a soft synthetic reverb tail (`ending()` in `score.py`).

In the Sintel chapter the raspberry on the answer's words is drawn over the recorded card (a multiply
overlay on words measured in the frame); the words and the answer are Gemini's.

**Video description credit** (required by CC BY):

```
Music: "Rainbows" by Scott Buckley – released under CC-BY 4.0. www.scottbuckley.com.au
https://www.scottbuckley.com.au/library/rainbows/ · https://creativecommons.org/licenses/by/4.0/
Edited (excerpt, cut and faded) and mixed with sound effects by Kenney and Joseph Sardin (CC0).

Film excerpts (shown with the extension running on them, with their English subtitles):
"Tears of Steel" (2012) and "Sintel" (2010) © Blender Foundation | mango.blender.org, durian.blender.org — CC BY 3.0
"Elephants Dream" (2006) Orange Open Movie Project, Blender Foundation | orange.blender.org — CC BY 2.5
https://creativecommons.org/licenses/by/3.0/ · https://creativecommons.org/licenses/by/2.5/
```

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
