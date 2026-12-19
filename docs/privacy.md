# WhatchaSay? — Privacy policy

_Last updated: 2026-12-19_

WhatchaSay? is a browser extension for learning English from videos. It has no server of its own,
no accounts and no analytics.

## What stays in your browser

- Your settings, the API keys you enter, subtitles you load, cached explanations and the phrases you
  save. They are kept in the extension's local storage and IndexedDB on your device. Keys are never
  synced and never exposed to web pages.

## What is sent, and to whom

Only when you ask for an explanation (click a word or line, or press the hotkey), the AI provider
**you** chose receives:

- the show details: the title, season and episode from "What are we watching?" or the page itself
  (its title, original title and short description), and where in the video the line is;
- the subtitle text of the episode up to the line you asked about (or a window of it, within the
  budget you set);
- the line and the words you selected, and the explanation language.

The request goes directly from your browser to that provider (for example Google, OpenAI, Anthropic,
OpenRouter, Groq, or a server on your own computer) under that provider's privacy policy. If you use
OpenSubtitles search, OpenSubtitles receives the title, season, episode and languages you searched for.

**Match by sound** (optional, on a button, after you agree once): about 20 seconds of the video's
audio are recorded in your browser and sent to Google Gemini with your own key, to transcribe them
and line the subtitles up with the speech. Nothing is recorded or sent otherwise; video is never sent.

**Anki** (optional): "Send to Anki" talks only to Anki on your own computer (the AnkiConnect add-on at
127.0.0.1); the downloaded file stays with you.

Nothing is sent to the developer of the extension.

## Permissions

- **Access to websites**: to find the video on a page and show subtitles next to it.
- **storage**: to keep your settings, keys and phrases.
- **identity**: only for the optional "Sign in with OpenRouter" button.
- **activeTab**: so the toolbar popup can tell what is on the current page.
- **webRequest** (optional, off by default): to notice subtitle files a page loads, when you turn this on.
- **Local addresses** (optional, asked on click): a model server on your own computer, or Anki through
  AnkiConnect.

## Licence

WhatchaSay? is open source under the MIT licence: https://github.com/rockstaneverdie/whatchasay

## Contact

Questions: open an issue at https://github.com/rockstaneverdie/whatchasay/issues
