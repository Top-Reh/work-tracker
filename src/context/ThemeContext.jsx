import { createContext, useContext, useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'work-tracker-theme';
const THEME_COLORS = { light: '#f4f6fb', dark: '#0b1220' };
const ThemeContext = createContext(null);

function systemTheme() {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/**
 * The user's choice is 'system' | 'light' | 'dark'. The resolved theme is written to
 * <html data-theme>, which switches the CSS color variables in index.css. index.html
 * applies the same choice before React loads, so dark mode never flashes white.
 */
export function ThemeProvider({ children }) {
  const [preference, setPreferenceState] = useState(() => localStorage.getItem(STORAGE_KEY) || 'system');
  const [system, setSystem] = useState(systemTheme);

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!media) return undefined;
    const onChange = () => setSystem(systemTheme());
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const theme = preference === 'system' ? system : preference;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme]);
  }, [theme]);

  const value = useMemo(() => ({
    preference,
    theme,
    setPreference: (next) => {
      localStorage.setItem(STORAGE_KEY, next);
      setPreferenceState(next);
    },
  }), [preference, theme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used within ThemeProvider');
  return value;
}
