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

- the show details from "What are we watching?" (title, season, episode, synopsis) if you filled them in;
- the subtitle text of the episode (all of it or a window around the line, within the budget you set);
- the line and the words you selected, your English level and the explanation language.

The request goes directly from your browser to that provider (for example Google, OpenAI, Anthropic,
OpenRouter, Groq, or a server on your own computer) under that provider's privacy policy. If you use
OpenSubtitles search, OpenSubtitles receives the title, season, episode and languages you searched for.

Video and audio are never recorded or sent anywhere. Nothing is sent to the developer of the extension.

## Permissions

- **Access to websites**: to find the video on a page and show subtitles next to it.
- **storage**: to keep your settings, keys and phrases.
- **identity**: only for the optional "Sign in with OpenRouter" button.
- **activeTab**: so the toolbar popup can tell what is on the current page.
- **webRequest** (optional, off by default): to notice subtitle files a page loads, when you turn this on.

## Contact

Questions: open an issue at https://github.com/rockstaneverdie/whatchasay/issues
