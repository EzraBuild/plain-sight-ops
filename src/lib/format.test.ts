import { describe, expect, it } from 'vitest';
import { formatDuration, formatTimeRange } from './format';

const MINUTE = 60_000;

describe('formatDuration', () => {
  it('rounds to the minute and drops units that are zero', () => {
    expect(formatDuration(20_000)).toBe('under 1 min');
    expect(formatDuration(45 * MINUTE)).toBe('45 min');
    expect(formatDuration(59.6 * MINUTE)).toBe('1 h');
    expect(formatDuration(135 * MINUTE)).toBe('2 h 15 min');
    expect(formatDuration(48 * 60 * MINUTE)).toBe('2 d');
    expect(formatDuration(76 * 60 * MINUTE)).toBe('3 d 4 h');
  });
});

describe('formatTimeRange', () => {
  // Built from local times, so the expectations hold in any time zone.
  const local = (day: number, hour: number) => new Date(2026, 9, day, hour).toISOString();

  it('names the day once when both ends fall on it', () => {
    const text = formatTimeRange(local(3, 14), local(3, 15));
    // Intl puts a narrow no-break space before AM and PM, which \s matches.
    expect(text).toMatch(/^[A-Z][a-z]+, Oct 3, 2:00\s?PM to 3:00\s?PM$/);
  });

  it('treats an hour that ends at midnight as part of its day, and handles open ends', () => {
    expect(formatTimeRange(local(3, 23), local(4, 0))).toMatch(/Oct 3, 11:00\s?PM to 12:00\s?AM$/);
    expect(formatTimeRange(local(3, 14), '')).toMatch(/^from .*Oct 3/);
    expect(formatTimeRange('', local(3, 14))).toMatch(/^before .*Oct 3/);
  });
});
