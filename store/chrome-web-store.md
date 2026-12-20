# Chrome Web Store listing — WhatchaSay?

Upload `.output/whatchasay-<version>-chrome.zip` (`pnpm zip:chrome`). Screenshots: `store/screenshots/`
(1280×800, made by `pnpm e2e:chrome ui-`, see below). Privacy policy URL: publish `docs/privacy.md`
(for example with GitHub Pages) and paste its address. The package's default language is English with a
Russian translation (`public/_locales`), so the listing can have an English and a Russian page: fill the
description, screenshots and promo tile for each.

## Name

WhatchaSay? — learn English from videos

## Summary (132 characters max)

The package carries both summaries in `public/_locales/{en,ru}/messages.json` (`extDescription`), so the
store fills the summary of each listing language from the package. Change them there, then rebuild.

RU: Субтитры на любом видео: кликните непонятную фразу — перевод и смысл в этой сцене. Повторяйте фразы и отправляйте в Anki.

EN: Subtitles on any video: click a phrase you missed for its translation and meaning in this scene. Review it or send it to Anki.

## Description (EN)

Watch films, series and YouTube in English without getting lost in slang.

- Subtitles at the bottom of the video, like ordinary ones. On YouTube and many players they switch on
  by themselves (including subtitle files the player loads); otherwise search OpenSubtitles or drop in
  your .srt / .vtt file. The player's own captions step aside.
- Click a word, a line or select a fragment: the video pauses and a short card shows the word-for-word
  translation, what it really means in this scene, and why — idioms, slang, jokes, references — in
  Russian or in simple English, without spoilers. "More" adds usage and examples. Space and you keep
  watching.
- Save a phrase with one key. Saved phrases come back for review at growing intervals, with a link back
  to the scene, and go to Anki with one click (AnkiConnect) or as an import file.
- Bring your own AI: Google Gemini (free key in a minute), OpenRouter (sign in with one click),
  Groq, OpenAI, Anthropic Claude, DeepSeek, Mistral, xAI, or a model on your own computer (Ollama,
  LM Studio). Keys stay in your browser.
- No account, no tracking, open source (MIT). Video never leaves your computer; audio only if you press
  "Match by sound".

## Description (RU)

Смотрите фильмы, сериалы и YouTube на английском и не теряйтесь в сленге.

- Субтитры внизу видео, как обычные. На YouTube и во многих плеерах включаются сами (в том числе
  файлы субтитров, которые загружает плеер); иначе — поиск в OpenSubtitles или ваш файл .srt/.vtt.
  Собственные субтитры плеера уступают место.
- Кликните слово, реплику или выделите фрагмент: видео встанет на паузу, а карточка покажет перевод
  дословно, настоящий смысл в этой сцене и почему — идиомы, сленг, шутки, отсылки — по-русски или на
  простом английском, без спойлеров. «Подробнее» добавит примеры. Пробел — смотрим дальше.
- Сохраняйте фразы одной клавишей. Они возвращаются на повторение с растущими интервалами, со
  ссылкой на сцену, и отправляются в Anki одной кнопкой (AnkiConnect) или файлом для импорта.
- Своя нейросеть: Google Gemini (бесплатный ключ за минуту), OpenRouter (вход в один клик), Groq,
  OpenAI, Anthropic Claude, DeepSeek, Mistral, xAI или модель на вашем компьютере (Ollama, LM Studio).
  Ключи хранятся только в браузере.
- Без аккаунта и слежки, открытый код (MIT). Видео не покидает компьютер; звук — только по кнопке
  «Подогнать по звуку».

## Category

Education → Language learning

## Single purpose

Helps users understand and learn English while watching videos: shows subtitles next to a video and
explains selected words and lines with an AI service the user configures.

## Permission justifications

| Permission                                                                                       | Why                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Host access `<all_urls>` (content script)                                                        | Finds the video on any page the user watches and shows the subtitle panel over it. The extension works with any video site and has no list of sites. |
| Hosts of AI providers (googleapis, openrouter, groq, openai, anthropic, deepseek, mistral, x.ai) | The background sends the user's explanation request to the provider the user chose, with the user's own key.                                         |
| OpenSubtitles (`api.opensubtitles.com`, `*.opensubtitles.com`)                                   | Subtitle search and download with the user's own OpenSubtitles key, only when the user searches.                                                     |
| `storage`                                                                                        | Settings, API keys (local only), saved phrases.                                                                                                      |
| `identity`                                                                                       | Optional "Sign in with OpenRouter" (OAuth PKCE) that returns the user's key without copy-paste.                                                      |
| `activeTab`                                                                                      | The toolbar popup reads the current tab's address to show the right next step.                                                                       |
| `webRequest` (optional)                                                                          | Off by default. When the user turns it on, response headers are checked to spot subtitle files the page loads. Nothing is blocked or modified.       |
| Optional hosts (`http://localhost/*`, `http://127.0.0.1/*`, `https://*/*`)                       | Requested on click for a local model server, a custom AI endpoint, or Anki desktop through AnkiConnect.                                              |

Remote code: none. All code is in the package.

## Data usage disclosure

- Collects: **website content** (subtitle text, selected words, the page's title and description) —
  sent only to the AI provider the user configured, only when the user asks for an explanation. With
  "Match by sound" (on a button, after consent) about 20 s of the video's audio go to Google Gemini with
  the user's key. Not sold, not used for anything else, not sent to the developer.
- Does not collect: personal identifiers, health, financial, authentication data (API keys are stored
  locally and sent only to their own provider), location, web history, user activity.

## Screenshots

`pnpm build:e2e:chrome && node scripts/e2e.mjs --chrome ui-` writes `.e2e/chrome/*.png`. Use
welcome-1-light, welcome-3-demo, options-ai-light, popup-dark and a video page with an open card.
Store screenshots must be 1280×800 or 640×400.
