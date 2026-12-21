import { vi } from 'vitest';
import '@testing-library/jest-dom';

// Mock ResizeObserver (used by recharts ResponsiveContainer)
global.ResizeObserver = vi.fn().mockImplementation(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
}));
