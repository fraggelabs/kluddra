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
  });
});
