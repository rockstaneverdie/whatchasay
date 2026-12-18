import { saveSecrets } from '../storage/secrets';

/**
 * OpenRouter sign-in with PKCE (openrouter.ai/docs/guides/overview/auth/oauth): the user logs in on
 * openrouter.ai, OpenRouter redirects to the extension's identity URL with a one-time code, and the
 * code is exchanged for a key that belongs to the user. Background only; the key never leaves it.
 */

const AUTH_URL = 'https://openrouter.ai/auth';
const EXCHANGE_URL = 'https://openrouter.ai/api/v1/auth/keys';

function base64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export async function pkcePair(): Promise<{ verifier: string; challenge: string }> {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return { verifier, challenge: base64url(new Uint8Array(digest)) };
}

export type OAuthResult = { ok: true } | { ok: false; code: 'cancelled' | 'failed'; message: string };

export async function openRouterSignIn(fetchImpl: typeof fetch = fetch): Promise<OAuthResult> {
  const identity = (browser as { identity?: typeof browser.identity }).identity;
  if (!identity?.launchWebAuthFlow) return { ok: false, code: 'failed', message: 'identity API unavailable' };
  const { verifier, challenge } = await pkcePair();
  const redirect = identity.getRedirectURL('openrouter');
  const url =
    `${AUTH_URL}?callback_url=${encodeURIComponent(redirect)}` +
    `&code_challenge=${challenge}&code_challenge_method=S256`;
  let back: string | undefined;
  try {
    back = await identity.launchWebAuthFlow({ url, interactive: true });
  } catch (e) {
    return { ok: false, code: 'cancelled', message: e instanceof Error ? e.message : String(e) };
  }
  const code = back ? new URL(back).searchParams.get('code') : null;
  if (!code) return { ok: false, code: 'cancelled', message: 'no code in the redirect' };
  try {
    const res = await fetchImpl(EXCHANGE_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: 'S256' }),
    });
    if (!res.ok) return { ok: false, code: 'failed', message: `HTTP ${res.status}` };
    const { key } = (await res.json()) as { key?: string };
    if (!key) return { ok: false, code: 'failed', message: 'no key in the answer' };
    await saveSecrets({ keys: { openrouter: key } });
    return { ok: true };
  } catch (e) {
    return { ok: false, code: 'failed', message: e instanceof Error ? e.message : String(e) };
  }
}
