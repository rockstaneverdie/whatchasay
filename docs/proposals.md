# Proposals (not built yet)

Ideas noticed while building. Ranked by benefit to a learner; the owner decides.

| #   | Idea                                                               | Benefit | Effort | Notes                                                                                               |
| --- | ------------------------------------------------------------------ | ------- | ------ | --------------------------------------------------------------------------------------------------- |
| 1   | **Direct Anki export (AnkiConnect)**                               | high    | low    | CSV exists; one button "Send to Anki" with a deck picker, cards with the scene link.                |
| 2   | **Review inside the video page**                                   | high    | medium | At the end of an episode: "5 phrases from this episode — review now?" in the panel.                 |
| 3   | **Dual subtitles**                                                 | high    | medium | A dim translated line under the active one (from the AI, cached per track); toggle per show.        |
| 4   | **Chrome built-in AI (Gemini Nano, Prompt API) as a no-key start** | medium  | medium | Works offline on capable PCs; weaker on jokes and references, so a "try now" option, not a default. |
| 5   | **Learning stats**                                                 | medium  | low    | Days in a row, phrases saved and reviewed per week, shown on the review tab.                        |
| 6   | **ASR from the playing audio (M5)**                                | high    | high   | For videos without any captions; spike on `captureStream` first (TZ 4.8).                           |
| 7   | **Hide the site's own captions everywhere**                        | medium  | low    | Done for YouTube; generic version switches page `<track>`s to hidden while ours show (opt-in).      |
| 8   | **Keyboard navigation of lines**                                   | medium  | low    | Arrow keys move a focus ring through lines, Enter explains (NFR-7).                                 |
| 9   | **Card position "top of the video"**                               | low     | low    | For small players where the card covers the next lines.                                             |
| 10  | **Explicit Gemini context caching**                                | medium  | medium | Cheaper, faster repeat requests per episode; measure first.                                         |
| 11  | **Measure first-token latency per model**                          | medium  | low    | The connection check already measures one request; a 10-request script would settle defaults.       |
| 12  | **Per-site memory of compact vs side panel**                       | low     | low    | 7.7 threshold; remember the user's choice per site.                                                 |
| 13  | **Shared explanation cache / backend (M6)**                        | medium  | high   | Only if the project stops being BYOK-only.                                                          |

Done since the last list: keyboard save (`S`), saved phrases marked in subtitles, scene links, spaced
repetition with a toolbar badge, YouTube captions, provider catalog with one-click OpenRouter.
