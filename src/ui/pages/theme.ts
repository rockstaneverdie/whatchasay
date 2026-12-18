import type { Theme, UiLang } from '../../core/storage/settings';

/** Extension pages follow the theme and language from settings. */
export function applyPageTheme(theme: Theme, lang: UiLang): void {
  const root = document.documentElement;
  if (theme === 'auto') delete root.dataset.theme;
  else root.dataset.theme = theme;
  root.lang = lang;
}
