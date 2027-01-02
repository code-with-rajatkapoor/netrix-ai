"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from 'react';
import { settingsApi } from '../../api/client';
import type { ThemePreference } from '../../types';

const THEME_STORAGE_KEY = 'netrix_theme';

interface ThemeContextType {
  theme: ThemePreference;
  resolvedTheme: 'light' | 'dark';
  setTheme: (theme: ThemePreference) => void;
  isMounted: boolean;
}

const ThemeContext = createContext<ThemeContextType | null>(null);

export { ThemeContext };

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemePreference>('system');
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>('light');
  const [isMounted, setIsMounted] = useState(false);
  const [syncing, setSyncing] = useState(false);

  // Compute resolved theme from preference + system preference
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const resolve = () => {
      if (theme === 'system') {
        setResolvedTheme(mediaQuery.matches ? 'dark' : 'light');
      } else {
        setResolvedTheme(theme);
      }
    };
    resolve();
    mediaQuery.addEventListener('change', resolve);
    return () => mediaQuery.removeEventListener('change', resolve);
  }, [theme]);

  // Apply resolved theme to document element
  useEffect(() => {
    if (!isMounted) return;
    if (resolvedTheme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [resolvedTheme, isMounted]);

  // Load saved theme from localStorage on mount
  useEffect(() => {
    setIsMounted(true);
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        setThemeState(saved);
      }
    } catch {
      // Ignore localStorage errors
    }
  }, []);

  // Persist theme to localStorage whenever it changes
  useEffect(() => {
    if (!isMounted) return;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore localStorage errors
    }
  }, [theme, isMounted]);

  const setTheme = useCallback(
    async (nextTheme: ThemePreference) => {
      setThemeState(nextTheme);
      setSyncing(true);
      try {
        const response = await settingsApi.updateTheme({
          theme_preference: nextTheme,
        });
        // The backend confirms the stored value; we trust local optimistic update
        // but could re-fetch here if needed.
        void response;
      } catch (err) {
        // If backend sync fails, we still keep the local preference
        console.warn('Failed to sync theme preference to backend:', err);
      } finally {
        setSyncing(false);
      }
    },
    [],
  );

  // Sync theme from backend on mount if user is authenticated.
  // Only applies when no localStorage preference exists — localStorage wins.
  useEffect(() => {
    if (!isMounted) return;
    let active = true;
    const hasLocalPreference = localStorage.getItem(THEME_STORAGE_KEY);
    if (hasLocalPreference === 'light' || hasLocalPreference === 'dark' || hasLocalPreference === 'system') {
      return;
    }
    settingsApi.getTheme()
      .then((response) => {
        if (active) {
          const backendTheme = response.data.theme_preference;
          setThemeState(backendTheme);
          try {
            localStorage.setItem(THEME_STORAGE_KEY, backendTheme);
          } catch {
            // Ignore
          }
        }
      })
      .catch(() => {
        // Backend may not be available or user not authenticated — keep localStorage/default
      });
    return () => { active = false; };
  }, [isMounted]);

  const value: ThemeContextType = {
    theme,
    resolvedTheme,
    setTheme,
    isMounted,
  };

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}

export default ThemeProvider;
