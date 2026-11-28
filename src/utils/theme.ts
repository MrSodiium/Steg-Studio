export type StudioTheme = 'slate' | 'midnight';

export const THEME_STORAGE_KEY = 'steg_studio_theme_v1';
export const THEME_CHANGED_EVENT = 'steg-studio-theme-changed';

const THEME_META_COLOR: Record<StudioTheme, string> = {
  slate: '#020617',
  midnight: '#03081a',
};

export function getStoredTheme(): StudioTheme {
  if (typeof window === 'undefined') return 'slate';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'midnight' ? 'midnight' : 'slate';
  } catch {
    return 'slate';
  }
}

let themeTransitionTimer: number | null = null;

export function applyTheme(theme: StudioTheme, persist: boolean = true): void {
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    if (persist) {
      root.classList.add('theme-transitioning');
      if (themeTransitionTimer !== null && typeof window !== 'undefined') {
        window.clearTimeout(themeTransitionTimer);
      }
      if (typeof window !== 'undefined') {
        themeTransitionTimer = window.setTimeout(() => {
          root.classList.remove('theme-transitioning');
          themeTransitionTimer = null;
        }, 230);
      }
    }
    root.setAttribute('data-theme', theme);
    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', THEME_META_COLOR[theme]);
    }
  }
  if (persist && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota errors cleanly
    }
    window.dispatchEvent(
      new CustomEvent<{ theme: StudioTheme }>(THEME_CHANGED_EVENT, {
        detail: { theme },
      })
    );
  }
}

export function getThemeCssVar(varName: string, fallback: string): string {
  if (typeof window === 'undefined' || typeof document === 'undefined') return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  return val || fallback;
}
