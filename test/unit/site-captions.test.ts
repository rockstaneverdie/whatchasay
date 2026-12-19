import { captionPlace, SiteCaptionHider } from '../../src/core/player/site-captions';

const box = (left: number, top: number, width: number, height: number) => ({
  left,
  top,
  width,
  height,
  right: left + width,
  bottom: top + height,
});
const VIDEO = box(0, 0, 640, 360);

describe('player-drawn captions', () => {
  it('knows where captions sit', () => {
    expect(captionPlace(box(64, 300, 512, 40), VIDEO)).toBe(true);
    expect(captionPlace(box(64, 20, 512, 40), VIDEO)).toBe(false); // top bar
    expect(captionPlace(box(0, 100, 640, 260), VIDEO)).toBe(false); // a whole layer
  });

  it('hides a block whose text keeps changing and gives it back', async () => {
    document.body.innerHTML = `
      <div id="player">
        <video></video>
        <div id="subs"><span></span></div>
        <div id="bar"><button>▶</button><span id="time">0:01</span></div>
      </div>`;
    const rects: Record<string, ReturnType<typeof box>> = {
      player: VIDEO,
      subs: box(64, 300, 512, 40),
      bar: box(0, 320, 640, 40),
      time: box(40, 330, 60, 20),
    };
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const own = rects[this.id] ?? (this.tagName === 'VIDEO' ? VIDEO : null);
      const parent = this.parentElement?.id ? rects[this.parentElement.id] : null;
      return (own ?? parent ?? box(0, 0, 0, 0)) as DOMRect;
    });
    const video = document.querySelector('video')!;
    const subs = document.getElementById('subs')!;
    const time = document.getElementById('time')!;
    const hider = new SiteCaptionHider(video, () => false);
    hider.start();
    hider.setActive(true);
    const flush = () => new Promise((r) => setTimeout(r, 0));
    for (const line of ['A time for leisure,', 'and takin’ ’er easy…']) {
      subs.innerHTML = `<span>${line}</span>`;
      time.textContent = '0:0' + line.length;
      await flush();
    }
    expect(subs.style.visibility).toBe('hidden');
    expect(time.style.visibility).toBe('');
    hider.setActive(false);
    expect(subs.style.visibility).toBe('');
    hider.stop();
  });
});
