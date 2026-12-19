import { errorFromFetch, errorFromResponse } from './http-errors';
import { GEMINI_BASE, thinkingConfigFor } from './provider-gemini';
import { ProviderError } from './types';

/** A phrase heard in a recorded clip; seconds from the clip's start. */
export interface HeardSegment {
  start: number;
  end: number;
  text: string;
}

const PROMPT = `Transcribe the speech in this audio clip (it comes from a film or a TV episode).
Return only a JSON array, one item per spoken phrase, in order:
[{"start": <seconds from the clip start>, "end": <seconds>, "text": "<exact words>"}]
If nobody speaks, return [].`;

/** Pulls the segments out of the model's answer, tolerating code fences and stray text. */
export function parseSegments(text: string): HeardSegment[] {
  const m = /\[[\s\S]*\]/.exec(text);
  if (!m) return [];
  let raw: unknown;
  try {
    raw = JSON.parse(m[0]);
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  return raw
    .map((r) => r as { start?: unknown; end?: unknown; text?: unknown })
    .filter((r) => typeof r.text === 'string' && Number.isFinite(Number(r.start)))
    .map((r) => ({
      start: Number(r.start),
      end: Number.isFinite(Number(r.end)) ? Number(r.end) : Number(r.start) + 2,
      text: String(r.text).trim(),
    }))
    .filter((s) => s.text.length > 0);
}

/**
 * Speech-to-text for subtitle sync, Gemini only (it accepts audio). The clip is a few seconds of the
 * audio the user is already playing, sent only when they press "Match to the sound".
 */
export async function transcribeWithGemini(
  apiKey: string,
  model: string,
  audioBase64: string,
  mime: string,
  signal: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<HeardSegment[]> {
  const thinking = thinkingConfigFor(model);
  let res: Response;
  try {
    res = await fetchImpl(`${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ inlineData: { mimeType: mime.split(';')[0], data: audioBase64 } }, { text: PROMPT }],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          maxOutputTokens: 2048,
          ...(thinking ? { thinkingConfig: thinking } : {}),
        },
      }),
      signal,
    });
  } catch (e) {
    throw errorFromFetch(e, signal);
  }
  if (!res.ok) throw await errorFromResponse(res);
  const body = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
  };
  const text = (body.candidates?.[0]?.content?.parts ?? [])
    .filter((p) => !p.thought)
    .map((p) => p.text ?? '')
    .join('');
  if (!text) throw new ProviderError('empty', 'no transcript');
  return parseSegments(text);
}
