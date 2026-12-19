# Third-party notices

WhatchaSay? itself is released under the MIT licence (see `LICENSE`). The extension package also
contains the following third-party work, each under its own licence.

| Component                                                                               | Where                                                                  | Licence                                            |
| --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------- |
| [Nunito](https://github.com/googlefonts/nunito) font, via `@fontsource-variable/nunito` | `public/fonts/` (bundled), logo outlines in `src/ui/brand/wordmark.ts` | SIL Open Font License 1.1 (`public/fonts/OFL.txt`) |
| [Lobe Icons](https://github.com/lobehub/lobe-icons), via `@lobehub/icons-static-svg`    | provider logos in `src/ui/pages/ProviderLogo.svelte`                   | MIT                                                |
| [Svelte](https://svelte.dev)                                                            | compiled into the extension                                            | MIT                                                |
| [@floating-ui/dom](https://floating-ui.com)                                             | card positioning                                                       | MIT                                                |
| [idb](https://github.com/jakearchibald/idb)                                             | IndexedDB wrapper                                                      | ISC                                                |
| [WXT](https://wxt.dev)                                                                  | build framework, its small runtime helpers                             | MIT                                                |

Provider names and logos (Google Gemini, OpenAI, Anthropic Claude, OpenRouter, Groq, DeepSeek,
Mistral, xAI Grok, Ollama, LM Studio, OpenSubtitles, Anki) are trademarks of their owners. They are
used only to name the services a user can connect; WhatchaSay? is not affiliated with or endorsed by
any of them.

All subtitle lines in tests, fixtures, demos and the prompt evaluation are invented for this project.
