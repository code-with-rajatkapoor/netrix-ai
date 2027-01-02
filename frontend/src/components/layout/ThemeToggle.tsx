"use client";

import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from './ThemeProvider';
import type { ThemePreference } from '../../types';

export function ThemeToggle() {
  const { theme, resolvedTheme, setTheme } = useTheme();

  const labels: Record<ThemePreference, string> = {
    light: 'Light mode',
    dark: 'Dark mode',
    system: 'System preference',
  };

  const icons: Record<'light' | 'dark', React.ReactNode> = {
    light: <Sun className="w-5 h-5" />,
    dark: <Moon className="w-5 h-5" />,
  };

  const icon = resolvedTheme === 'dark' ? icons.dark : icons.light;

  return (
    <button
      onClick={() => {
        const next: ThemePreference =
          theme === 'system' ? 'dark' : theme === 'dark' ? 'light' : 'system';
        setTheme(next);
      }}
      className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-border bg-card text-foreground hover:bg-accent transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
      aria-label={labels[theme]}
      title={labels[theme]}
    >
      <span className="sr-only">{labels[theme]}</span>
      {icon}
    </button>
  );
}

export default ThemeToggle;
