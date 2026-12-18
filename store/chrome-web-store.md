# Chrome Web Store listing — WhatchaSay?

Upload `.output/whatchasay-<version>-chrome.zip` (`pnpm zip:chrome`). Screenshots: `store/screenshots/`
(1280×800, made by `pnpm e2e:chrome ui-`, see below). Privacy policy URL: publish `docs/privacy.md`
(for example with GitHub Pages) and paste its address.

## Name

WhatchaSay? — learn English from videos

## Summary (132 characters max)

RU: Субтитры рядом с видео: кликните непонятное слово — ИИ объяснит смысл в этой сцене. Сохраняйте и повторяйте фразы.

EN: Subtitles beside any video: click a word you missed and an AI explains it in context. Save phrases and review them later.

## Description (EN)

Watch films, series and YouTube in English without getting lost in slang.

- Subtitles appear beside the video. On YouTube they load by themselves; elsewhere use the page's own
  tracks, search OpenSubtitles or drop in your .srt / .vtt file.
- Click a word, a line or select a fragment: the video pauses and a short card explains what it
  really means in this scene — idioms, slang, jokes, references — at your level (A2–C1), in Russian
  or in simple English. Space and you keep watching.
- Save an explanation with one key. Saved phrases come back for review at growing intervals, with a
  link back to the scene, and they are marked when they appear in subtitles again.
- Bring your own AI: Google Gemini (free key in a minute), OpenRouter (sign in with one click),
  Groq, OpenAI, Anthropic Claude, DeepSeek, Mistral, xAI, or a model on your own computer (Ollama,
  LM Studio). Keys stay in your browser.
- No account, no tracking. Video and audio never leave your computer.

## Description (RU)

Смотрите фильмы, сериалы и YouTube на английском и не теряйтесь в сленге.

- Субтитры появляются рядом с видео. На YouTube — сами, на других сайтах — дорожки страницы, поиск
  в OpenSubtitles или ваш файл .srt/.vtt.
- Кликните слово, реплику или выделите фрагмент: видео встанет на паузу, а карточка коротко объяснит,
  что это значит именно в этой сцене — идиомы, сленг, шутки, отсылки — под ваш уровень (A2–C1),
  по-русски или на простом английском. Пробел — смотрим дальше.
- Сохраняйте объяснения одной клавишей. Фразы возвращаются на повторение с растущими интервалами,
  со ссылкой на сцену, и подсвечиваются, когда снова встречаются в субтитрах.
- Своя нейросеть: Google Gemini (бесплатный ключ за минуту), OpenRouter (вход в один клик), Groq,
  OpenAI, Anthropic Claude, DeepSeek, Mistral, xAI или модель на вашем компьютере (Ollama, LM Studio).
  Ключи хранятся только в браузере.
- Без аккаунта и слежки. Видео и звук не покидают ваш компьютер.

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
| `storage`                                                                                        | Settings, API keys (local only), saved phrases.                                                                                                      |
| `identity`                                                                                       | Optional "Sign in with OpenRouter" (OAuth PKCE) that returns the user's key without copy-paste.                                                      |
| `activeTab`                                                                                      | The toolbar popup reads the current tab's address to show the right next step.                                                                       |
| `webRequest` (optional)                                                                          | Off by default. When the user turns it on, response headers are checked to spot subtitle files the page loads. Nothing is blocked or modified.       |
| Optional hosts (`http://localhost/*`, `https://*/*`)                                             | Requested on click for a local model server or a custom AI endpoint, and for OpenSubtitles.                                                          |

Remote code: none. All code is in the package.

## Data usage disclosure

- Collects: **website content** (subtitle text and selected words) — sent only to the AI provider the
  user configured, only when the user asks for an explanation. Not sold, not used for anything else,
  not sent to the developer.
- Does not collect: personal identifiers, health, financial, authentication data (API keys are stored
  locally and sent only to their own provider), location, web history, user activity.

## Screenshots

`pnpm build:e2e:chrome && node scripts/e2e.mjs --chrome ui-` writes `.e2e/chrome/*.png`. Use
welcome-1-light, welcome-3-demo, options-ai-light, popup-dark and a video page with an open card.
Store screenshots must be 1280×800 or 640×400.
