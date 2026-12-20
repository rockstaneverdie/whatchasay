# Changelog

## Unreleased

- Subtitle files a player loaded from another server open again ("These subtitles won’t open" in
  Firefox), and a refused file is no longer requested over and over.
- Changing the voice-over or episode in players such as hdrezka’s keeps the English subtitles on,
  and no longer switches on the file of the previous voice-over.

## 2.0.1 — 2026-12-20

- The extension's name and store summary are translated: Russian-speaking users see the Russian summary
  in Chrome Web Store and Firefox Add-ons (`_locales`).
- First version listed on addons.mozilla.org.

## 2.0.0 — 2026-12-19

WhatchaSay? 2.0: now for Chrome (Manifest V3) as well as Firefox, rebuilt around a calmer interface,
a free AI to start with and Anki. Open source under the MIT licence. (0.x was a Firefox-only preview.)

**Watching**

- Subtitles at the bottom centre of any HTML5 video, in our own style; size and position adjustable,
  a side panel with the whole transcript as an option.
- Subtitles switch on by themselves where possible: YouTube captions, the page's text tracks, and
  subtitle files a player has already downloaded (for example Playerjs embeds). The English file next
  to a local-language one is found too. The player's own captions are hidden while ours show.
- Players in cross-origin frames, shadow DOM and custom fullscreen layers; the film's title is taken
  from the main page.
- OpenSubtitles search with your own key; "Match by sound" lines subtitles up with the speech.

**Explanations**

- Click or select a phrase: the card shows the word-for-word translation, what it really means in
  this scene, and a short why. "More" adds usage, origin and two examples. No spoilers: the AI sees
  only lines up to the current one and is told where in the video you are.
- Bring your own AI: Google Gemini (free key, flash-lite first so the free quota lasts), OpenRouter
  (one-click sign-in), Groq, OpenAI, Anthropic Claude, DeepSeek, Mistral, xAI, Ollama, LM Studio or
  any OpenAI-compatible server. Daily free limits are remembered and the next model is used.

**Learning**

- Save phrases with one key; spaced review with a link back to the scene; saved phrases are marked
  when they come up again.
- Export to Anki: one click through AnkiConnect (own deck and note type), or an import file.

**First run**

- Three steps: choose an AI (Gemini recommended), get the key with a short animated guide, try a demo
  scene. The mascot reacts without words and looks away while you paste a key.
