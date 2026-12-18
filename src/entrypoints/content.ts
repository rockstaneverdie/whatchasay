import { YouTubeAdapter } from '../adapters/youtube/client';
import { isYouTubeHost } from '../adapters/youtube/protocol';
import { SubtextApp } from '../ui/app';
import { ExplainClient } from '../ui/explain-client';
import { SourcesClient } from '../ui/sources-client';
import { installE2EHooks } from '../utils/e2e-hooks';
import { log } from '../utils/log';

export default defineContentScript({
  matches: ['<all_urls>'],
  allFrames: true,
  // Players built by script inside an iframe without a URL (about:blank, about:srcdoc) count too.
  matchAboutBlank: true,
  // Chrome: also frames whose origin is opaque (srcdoc, blob:, data:) inherit from their parent.
  matchOriginAsFallback: true,
  // FR-V8: as early as possible, so our keyboard listeners precede the page's. The UI itself is
  // still created only when a suitable <video> exists.
  runAt: 'document_start',
  // Styles are injected by Svelte into our own shadow root (see svelte.config.js).
  cssInjectionMode: 'manual',

  main(ctx) {
    if (import.meta.env.MODE === 'e2e') installE2EHooks();
    // Nothing is shown until a suitable <video> appears (lazy UI, FR-V4).
    const app = new SubtextApp(ctx);
    const explain = new ExplainClient(app);
    new SourcesClient(app);
    const youtube = isYouTubeHost(location.hostname) ? new YouTubeAdapter(app) : null;
    ctx.onInvalidated(() => {
      explain.destroy();
      youtube?.destroy();
    });
    app.start().catch((e) => log.error('start failed', e));
  },
});
