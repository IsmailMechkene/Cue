import { useEffect, useState } from 'react';

export const THEME_OPTIONS = ['Light', 'Dark', 'Auto'] as const;
export type ThemeOption = (typeof THEME_OPTIONS)[number];

const TO_SOURCE: Record<ThemeOption, CueThemeSource> = { Light: 'light', Dark: 'dark', Auto: 'system' };
const FROM_SOURCE: Record<CueThemeSource, ThemeOption> = { light: 'Light', dark: 'Dark', system: 'Auto' };

/**
 * App-wide appearance. In Electron the main process sets nativeTheme.themeSource, which
 * changes prefers-color-scheme in every window (main window, popover, …) at once.
 * In a plain browser (gallery preview) it falls back to <html data-theme> on this page.
 */
export function useAppTheme() {
  const [theme, setThemeState] = useState<ThemeOption>('Auto');

  useEffect(() => {
    window.cue?.theme.get().then((source) => setThemeState(FROM_SOURCE[source]));
  }, []);

  const setTheme = (value: ThemeOption) => {
    setThemeState(value);
    if (window.cue) {
      window.cue.theme.set(TO_SOURCE[value]);
    } else if (value === 'Auto') {
      delete document.documentElement.dataset.theme;
    } else {
      document.documentElement.dataset.theme = value.toLowerCase();
    }
  };

  return [theme, setTheme] as const;
}
