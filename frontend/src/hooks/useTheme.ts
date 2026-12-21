import { useCallback, useEffect, useState } from 'react';

const THEME_KEY = 'theme';
const THEME_EVENT = 'netrix:theme-change';

function getStoredTheme(): boolean {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved !== null) return saved === 'dark';
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/**
 * Single source of truth for dark mode state.
 * Preference lives in localStorage; document classList is the live state.
 * Components share state via a custom 'netrix:theme-change' event so toggles
 * anywhere in the app stay in sync (Layout header toggle <-> Settings page).
 */
export function useTheme() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved !== null) return saved === 'dark';
    return document.documentElement.classList.contains('dark') || getStoredTheme();
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  useEffect(() => {
    const handler = () => setIsDark(getStoredTheme());
    window.addEventListener(THEME_EVENT, handler);
    return () => window.removeEventListener(THEME_EVENT, handler);
  }, []);

  const toggleTheme = useCallback(() => {
    const next = !isDark;
    localStorage.setItem(THEME_KEY, next ? 'dark' : 'light');
    setIsDark(next);
    window.dispatchEvent(new Event(THEME_EVENT));
  }, [isDark]);

  return { isDark, toggleTheme };
}
