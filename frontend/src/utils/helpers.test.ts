import { describe, it, expect } from 'vitest';
import { formatNumber, formatRiskScore } from './helpers';

describe('formatNumber', () => {
  it('formats small numbers as-is', () => {
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(7)).toBe('7');
    expect(formatNumber(999)).toBe('999');
  });

  it('formats thousands with K suffix', () => {
    expect(formatNumber(1000)).toBe('1.0K');
    expect(formatNumber(1500)).toBe('1.5K');
    expect(formatNumber(9999)).toBe('10.0K');
  });

  it('formats millions with M suffix', () => {
    expect(formatNumber(1000000)).toBe('1.0M');
    expect(formatNumber(2500000)).toBe('2.5M');
  });
});

describe('formatRiskScore', () => {
  it('formats score with one decimal', () => {
    expect(formatRiskScore(41.41)).toBe('41.4');
    expect(formatRiskScore(0)).toBe('0.0');
    expect(formatRiskScore(100)).toBe('100.0');
  });
});
