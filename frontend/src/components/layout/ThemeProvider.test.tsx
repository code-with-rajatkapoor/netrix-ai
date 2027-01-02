import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React, { type ReactNode } from 'react';

vi.mock('../../api/client', () => ({
  settingsApi: {
    getTheme: vi.fn(() => Promise.resolve({ data: { theme_preference: 'system' }, status: 200, statusText: 'OK', headers: {}, config: {} })),
    updateTheme: vi.fn(() => Promise.resolve({ data: { theme_preference: 'system' }, status: 200, statusText: 'OK', headers: {}, config: {} })),
  },
}));

import { settingsApi } from '../../api/client';
import { ThemeProvider, useTheme } from './ThemeProvider';
import { ThemeToggle } from './ThemeToggle';

function TestWrapper({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      {children}
    </ThemeProvider>
  );
}

function TestConsumer() {
  const { theme, resolvedTheme, setTheme, isMounted } = useTheme();
  return (
    <div>
      <span data-testid="theme">{theme}</span>
      <span data-testid="resolved-theme">{resolvedTheme}</span>
      <span data-testid="mounted">{String(isMounted)}</span>
      <button onClick={() => setTheme('dark')}>Set Dark</button>
      <button onClick={() => setTheme('light')}>Set Light</button>
      <button onClick={() => setTheme('system')}>Set System</button>
    </div>
  );
}

describe('ThemeProvider', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    // Set default mock for getTheme so backend sync doesn't fail
    vi.mocked(settingsApi.getTheme).mockResolvedValue({
      data: { theme_preference: 'system' },
      status: 200,
      statusText: 'OK',
      headers: {} as any,
      config: { headers: {} as any },
    });
    vi.mocked(settingsApi.updateTheme).mockResolvedValue({
      data: { theme_preference: 'system' },
      status: 200,
      statusText: 'OK',
      headers: {} as any,
      config: { headers: {} as any },
    });
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    vi.restoreAllMocks();
  });

  it('provides theme context with default system value', async () => {
    render(
      <TestWrapper>
        <TestConsumer />
      </TestWrapper>,
    );
    // Wait for async backend sync to complete
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.getByTestId('mounted').textContent).toBe('true');
  });

  it('toggles to dark mode and applies dark class', async () => {
    vi.mocked(settingsApi.updateTheme).mockResolvedValue({ data: { theme_preference: 'dark' }, status: 200, statusText: 'OK', headers: {} as any, config: { headers: {} as any } });
    render(
      <TestWrapper>
        <TestConsumer />
      </TestWrapper>,
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    fireEvent.click(screen.getByText('Set Dark'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.getByTestId('theme').textContent).toBe('dark');
    expect(screen.getByTestId('resolved-theme').textContent).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('toggles to light mode and removes dark class', async () => {
    vi.mocked(settingsApi.updateTheme).mockResolvedValue({ data: { theme_preference: 'light' }, status: 200, statusText: 'OK', headers: {} as any, config: { headers: {} as any } });
    render(
      <TestWrapper>
        <TestConsumer />
      </TestWrapper>,
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    fireEvent.click(screen.getByText('Set Dark'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    fireEvent.click(screen.getByText('Set Light'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.getByTestId('theme').textContent).toBe('light');
    expect(screen.getByTestId('resolved-theme').textContent).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('persists theme to localStorage', async () => {
    vi.mocked(settingsApi.updateTheme).mockResolvedValue({ data: { theme_preference: 'dark' }, status: 200, statusText: 'OK', headers: {} as any, config: { headers: {} as any } });
    render(
      <TestWrapper>
        <TestConsumer />
      </TestWrapper>,
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    fireEvent.click(screen.getByText('Set Dark'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(localStorage.getItem('netrix_theme')).toBe('dark');
  });

  it('loads theme from localStorage on mount', async () => {
    localStorage.setItem('netrix_theme', 'light');
    render(
      <TestWrapper>
        <TestConsumer />
      </TestWrapper>,
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.getByTestId('theme').textContent).toBe('light');
  });

  it('persists theme to localStorage when changed', async () => {
    render(
      <TestWrapper>
        <TestConsumer />
      </TestWrapper>,
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    fireEvent.click(screen.getByText('Set Dark'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(localStorage.getItem('netrix_theme')).toBe('dark');
  });

  it('calls backend API to update theme when changed', async () => {
    vi.mocked(settingsApi.updateTheme).mockResolvedValue({
      data: { theme_preference: 'dark' },
      status: 200,
      statusText: 'OK',
      headers: {} as any,
      config: { headers: {} as any },
    });
    render(
      <TestWrapper>
        <TestConsumer />
      </TestWrapper>,
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    fireEvent.click(screen.getByText('Set Dark'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(settingsApi.updateTheme).toHaveBeenCalledWith({
      theme_preference: 'dark',
    });
  });
});

describe('ThemeToggle', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    vi.mocked(settingsApi.getTheme).mockResolvedValue({
      data: { theme_preference: 'system' },
      status: 200,
      statusText: 'OK',
      headers: {} as any,
      config: { headers: {} as any },
    });
    vi.mocked(settingsApi.updateTheme).mockResolvedValue({
      data: { theme_preference: 'system' },
      status: 200,
      statusText: 'OK',
      headers: {} as any,
      config: { headers: {} as any },
    });
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    vi.restoreAllMocks();
  });

  it('renders toggle button', async () => {
    render(
      <TestWrapper>
        <ThemeToggle />
      </TestWrapper>,
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    // The toggle should exist as a button
    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBeGreaterThan(0);
  });

  it('cycles through themes on click', async () => {
    render(
      <TestWrapper>
        <ThemeToggle />
      </TestWrapper>,
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    const button = screen.getAllByRole('button')[0];
    // Click 1: system -> dark
    fireEvent.click(button);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    // Click 2: dark -> light
    fireEvent.click(button);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    // Click 3: light -> system
    fireEvent.click(button);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});
