import { describe, expect, it } from 'vitest';
import { sortOrderBetween } from './sortOrder';

describe('sortOrderBetween', () => {
  it('generates valid lowercase alphanumeric midpoint keys strictly between neighbors', () => {
    const validRe = /^[0-9a-z]+$/;
    const first = sortOrderBetween(null, null);
    expect(first).toMatch(validRe);

    const beforeFirst = sortOrderBetween(null, first);
    expect(beforeFirst).toMatch(validRe);
    expect(beforeFirst < first).toBe(true);

    const afterFirst = sortOrderBetween(first, null);
    expect(afterFirst).toMatch(validRe);
    expect(afterFirst > first).toBe(true);

    const mid = sortOrderBetween(first, afterFirst);
    expect(mid).toMatch(validRe);
    expect(mid > first && mid < afterFirst).toBe(true);

    // Repeated insertions between tightly adjacent keys remain strictly ordered
    let left = 'a';
    const right = 'b';
    for (let i = 0; i < 12; i++) {
      const next = sortOrderBetween(left, right);
      expect(next).toMatch(validRe);
      expect(next > left && next < right).toBe(true);
      left = next;
    }

    // Repeated prepends at the top stay strictly ordered in ASCII and compact
    let head = 'm000010';
    for (let i = 0; i < 40; i++) {
      const prev = sortOrderBetween(null, head);
      expect(prev).toMatch(validRe);
      expect(prev < head).toBe(true);
      expect(prev.length).toBeLessThanOrEqual(4);
      head = prev;
    }

    // Uppercase ASCII keys from older devices still sort cleanly before them
    const beforeUpper = sortOrderBetween(null, 'O');
    expect(beforeUpper).toMatch(validRe);
    expect(beforeUpper < 'O').toBe(true);
  });
});
