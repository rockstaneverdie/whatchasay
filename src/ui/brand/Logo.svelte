<script lang="ts">
  import { WORDMARK } from './wordmark';

  /**
   * The logo: "WhatchaSay" in raspberry Nunito ExtraBold (outlines from scripts/gen-brand.mjs), then
   * the mascot's face in its "?" pose in the text colour. The face is the name's only question mark:
   * a little taller than the capitals and set apart so it reads as a face, not as punctuation.
   * `mono` draws the word in the text colour too (one-colour use). Geometry kept in step with
   * gen-brand.mjs.
   */
  let { class: cls = '', label, mono = false }: { class?: string; label?: string; mono?: boolean } = $props();

  const B = WORDMARK.baseline;
  const scale = (B * 1.25) / 64;
  const markX = WORDMARK.width + 0.32 * B;
  const markY = B - 64 * scale - 0.04 * B;
  const minY = Math.min(0, markY);
  const width = Math.ceil(markX + 80 * scale);
  const height = Math.ceil(Math.max(WORDMARK.height, markY + 64 * scale) - minY);
  const word = $derived(mono ? 'currentColor' : 'var(--accent, #ff3d71)');
</script>

<svg
  class={cls}
  role={label ? 'img' : undefined}
  aria-label={label}
  aria-hidden={label ? undefined : 'true'}
  xmlns="http://www.w3.org/2000/svg"
  viewBox="0 {minY.toFixed(2)} {width} {height}"
  ><path d={WORDMARK.d} fill={word} /><g
    transform="translate({markX.toFixed(2)} {markY.toFixed(2)}) scale({scale.toFixed(4)}) translate(-24 -22)"
    ><path
      d="M28 46L52 50.5M72 42A14 14 0 1 1 95.9 49.9C91 53 86 55 86 60"
      fill="none"
      stroke="currentColor"
      stroke-width="8"
      stroke-linecap="round"
      stroke-linejoin="round"
    /><circle cx="40" cy="78" r="8" fill="currentColor" /><circle
      cx="86"
      cy="78"
      r="8"
      fill="currentColor"
    /></g
  ></svg
>
