import { installYouTubeBridge } from '../adapters/youtube/bridge-main';

/** YouTube only, in the page's own world: see src/adapters/youtube/bridge-main.ts. */
export default defineContentScript({
  matches: ['*://www.youtube.com/*', '*://m.youtube.com/*', '*://www.youtube-nocookie.com/*'],
  world: 'MAIN',
  runAt: 'document_start',
  allFrames: true,
  main() {
    installYouTubeBridge();
  },
});
