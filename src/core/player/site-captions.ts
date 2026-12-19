/**
 * Captions a player draws itself (Playerjs, many embed players): plain text blocks over the lower
 * part of the video, not text tracks, so `TextTrack.mode` cannot hide them. While our subtitles
 * show, two lines of text in the same place read badly, so such blocks are hidden and given back
 * afterwards.
 *
 * A block counts as captions when its text changes again and again during playback, it lies over
 * the lower part of the video, holds no controls, and is not a clock. Nothing is hidden until a
 * block has changed at least twice, so a one-off label never disappears.
 */

const INTERACTIVE =
  'button, a[href], input, select, textarea, [role="button"], [role="slider"], [role="menu"]';
const CLOCK = /^[\d\s:./-]*$/;
const MIN_CHANGES = 2;

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

/** Is a text block placed where captions go: inside the video, lower 70%, at most a third of its height? */
export function captionPlace(block: Box, video: Box): boolean {
  if (block.width <= 0 || block.height <= 0) return false;
  const cx = (block.left + block.right) / 2;
  const insideX = cx > video.left && cx < video.right;
  const lowerPart = block.top >= video.top + video.height * 0.3 && block.bottom <= video.bottom + 4;
  return insideX && lowerPart && block.height <= video.height / 3;
}

export class SiteCaptionHider {
  private readonly changes = new WeakMap<HTMLElement, number>();
  private readonly found = new Set<HTMLElement>();
  /** Element → its own inline visibility before we hid it. */
  private readonly hidden = new Map<HTMLElement, [string, string]>();
  private observer: MutationObserver | null = null;
  private active = false;

  constructor(
    private readonly video: HTMLVideoElement,
    /** Our own overlay host; never touched. */
    private readonly isOwn: (el: Element) => boolean,
  ) {}

  start(): void {
    const root = this.playerRoot();
    if (!root || typeof MutationObserver === 'undefined') return;
    this.observer = new MutationObserver((records) => {
      for (const r of records) this.noteChange(r.target);
    });
    this.observer.observe(root, { subtree: true, childList: true, characterData: true });
  }

  /** Hide (true) or give back (false) the player's captions. */
  setActive(on: boolean): void {
    this.active = on;
    if (on) for (const el of this.found) this.hide(el);
    else this.restore();
  }

  stop(): void {
    this.observer?.disconnect();
    this.observer = null;
    this.restore();
  }

  /** The smallest ancestor of the video that is about the video's size: where players put layers. */
  private playerRoot(): Element | null {
    const v = this.video.getBoundingClientRect();
    let el: Element | null = this.video.parentElement;
    let best: Element | null = el;
    for (let i = 0; el && i < 6; i++, el = el.parentElement) {
      const r = el.getBoundingClientRect();
      if (r.width > v.width * 1.6 || r.height > v.height * 1.8) break;
      best = el;
    }
    return best;
  }

  private noteChange(node: Node): void {
    const start = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
    if (!start || this.isOwn(start)) return;
    const block = this.blockOf(start);
    if (!block || this.found.has(block)) return;
    const text = (block.textContent ?? '').trim();
    if (text.length < 2 || CLOCK.test(text)) return;
    if (!captionPlace(block.getBoundingClientRect(), this.video.getBoundingClientRect())) return;
    const n = (this.changes.get(block) ?? 0) + 1;
    this.changes.set(block, n);
    if (n < MIN_CHANGES) return;
    this.found.add(block);
    if (this.active) this.hide(block);
  }

  /**
   * The caption block a changed node belongs to: the highest ancestor that still holds no controls
   * and is no taller than a caption area. Hiding it hides every line at once.
   */
  private blockOf(el: Element): HTMLElement | null {
    if (el.closest(INTERACTIVE) || el === this.video) return null;
    const vh = this.video.getBoundingClientRect().height;
    let block: HTMLElement | null = el instanceof HTMLElement ? el : null;
    let cur = el.parentElement;
    for (let depth = 0; cur && depth < 6; depth++) {
      if (cur.contains(this.video) || cur.querySelector(INTERACTIVE)) break;
      if (cur.getBoundingClientRect().height > vh / 3) break;
      block = cur;
      cur = cur.parentElement;
    }
    return block;
  }

  private hide(el: HTMLElement): void {
    if (this.hidden.has(el)) return;
    this.hidden.set(el, [
      el.style.getPropertyValue('visibility'),
      el.style.getPropertyPriority('visibility'),
    ]);
    el.style.setProperty('visibility', 'hidden', 'important');
  }

  private restore(): void {
    for (const [el, [value, priority]] of this.hidden) {
      if (value) el.style.setProperty('visibility', value, priority);
      else el.style.removeProperty('visibility');
    }
    this.hidden.clear();
  }
}
