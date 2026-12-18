import 'fake-indexeddb/auto';
import { fireEvent, render, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import SettingsForm from '../../src/entrypoints/options/SettingsForm.svelte';
import Popup from '../../src/entrypoints/popup/App.svelte';
import ProviderHub from '../../src/ui/pages/ProviderHub.svelte';
import { DEFAULT_SETTINGS, loadSettings } from '../../src/core/storage/settings';
import { loadSecrets } from '../../src/core/storage/secrets';
import { pageT, type PageKey } from '../../src/i18n/pages';
import { reactive } from '../reactive.svelte';

const t = (key: PageKey, params?: Record<string, string | number>) => pageT('ru', key, params);

beforeEach(() => {
  fakeBrowser.reset();
  vi.useRealTimers();
  vi.spyOn(fakeBrowser.permissions, 'contains').mockResolvedValue(true as never);
});

/** Stands in for the background's runtime.onMessage handlers. */
function background(answers: Record<string, unknown>) {
  vi.spyOn(fakeBrowser.runtime, 'sendMessage').mockImplementation((async (msg: { type: string }) =>
    msg.type in answers ? { ok: true, value: answers[msg.type] } : undefined) as never);
}

describe('options: ProviderHub', () => {
  it('saves a pasted key to storage.local only and checks it at once', async () => {
    background({
      'provider/status': { active: 'gemini', configured: false, model: '', providers: [] },
      'provider/test': {
        ok: true,
        model: 'gemini-3.8-flash',
        models: [{ id: 'gemini-3.8-flash', label: 'x' }],
        latencyMs: 820,
      },
    });
    const settings = reactive(structuredClone(DEFAULT_SETTINGS));
    const { container } = render(ProviderHub, { props: { settings, t, showPaste: false } });
    await new Promise((r) => setTimeout(r, 20)); // stored keys finish loading first
    const key = container.querySelector<HTMLInputElement>('input.key')!;
    await fireEvent.input(key, { target: { value: '  AIzaSyA1234567890abcdefghijklmnopqrstuv  ' } });
    await fireEvent.paste(key);
    await waitFor(() => expect(container.textContent).toContain('Подключено'));
    expect(container.textContent).toContain('gemini-3.8-flash · ответ за 0,8 с');
    expect(await loadSecrets()).toEqual({ keys: { gemini: 'AIzaSyA1234567890abcdefghijklmnopqrstuv' } });
    expect(await fakeBrowser.storage.sync.get(null)).toEqual({});
    expect(key.type).toBe('password');
  });

  it('recognises a key pasted into the universal field', async () => {
    background({
      'provider/status': { active: 'gemini', configured: false, model: '', providers: [] },
      'provider/test': { ok: false, code: 'bad-key', message: 'invalid', status: 401 },
    });
    const settings = reactive(structuredClone(DEFAULT_SETTINGS));
    const { container } = render(ProviderHub, { props: { settings, t } });
    const any = container.querySelector<HTMLInputElement>('.paste input')!;
    await fireEvent.input(any, { target: { value: 'gsk_abcdefghijklmnopqrstuvwxyz12' } });
    await waitFor(() => expect(container.textContent).toContain('Ключ не подошёл'));
    expect(container.querySelector('.card h3')!.textContent).toBe('Groq');
    expect((await loadSecrets()).keys).toEqual({ groq: 'gsk_abcdefghijklmnopqrstuvwxyz12' });
  });

  it('offers sign-up and key links for the chosen provider, and asks for local host access', async () => {
    vi.mocked(fakeBrowser.permissions.contains).mockResolvedValue(false as never);
    background({ 'provider/status': { active: 'gemini', configured: false, model: '', providers: [] } });
    const settings = reactive(structuredClone(DEFAULT_SETTINGS));
    const { container, getByText } = render(ProviderHub, { props: { settings, t } });
    await fireEvent.click(getByText('Anthropic Claude'));
    const links = [...container.querySelectorAll<HTMLAnchorElement>('.card a')].map((a) => a.href);
    expect(links).toContain('https://platform.claude.com/settings/keys');
    await fireEvent.click(getByText('Ollama'));
    await waitFor(() => expect(container.textContent).toContain('Разрешить доступ к http://localhost/*'));
    expect(container.querySelector<HTMLAnchorElement>('.card a')!.href).toBe('https://ollama.com/download');
  });
});

describe('options: SettingsForm', () => {
  it('captures hotkeys by code', async () => {
    const settings = reactive(structuredClone(DEFAULT_SETTINGS));
    const { container } = render(SettingsForm, { props: { settings, section: 'keys', t } });
    const field = container.querySelectorAll<HTMLInputElement>('.hotkeys input')[1]!;
    await fireEvent.keyDown(field, { code: 'KeyX', key: 'x', shiftKey: true });
    expect(field.value).toBe('Shift+X');
    await waitFor(async () => expect((await loadSettings()).hotkeys.explain).toBe('Shift+KeyX'));
  });

  it('saves the level from the level cards', async () => {
    const settings = reactive(structuredClone(DEFAULT_SETTINGS));
    const { container } = render(SettingsForm, { props: { settings, section: 'learning', t } });
    await fireEvent.click(container.querySelector('input[value="C1"]')!);
    await waitFor(async () => expect((await loadSettings()).level).toBe('C1'));
  });
});

describe('popup', () => {
  it('reports a page without a video and a missing key', async () => {
    background({
      'provider/status': { active: 'gemini', configured: false, model: '', providers: [] },
      'review/stats': { total: 0, due: 0 },
    });
    const { container } = render(Popup);
    await waitFor(() => expect(container.textContent).toContain('Откройте страницу с видео'));
    expect(container.textContent).toContain('Подключить нейросеть');
  });
});
