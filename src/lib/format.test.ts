import { describe, expect, it } from 'vitest';
import { formatDuration } from './format';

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
