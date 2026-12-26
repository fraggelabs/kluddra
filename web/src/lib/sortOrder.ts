/**
 * Lexicographical midpoint sort keys matching Kluddra Server's isValidSortOrder ([0-9a-z]).
 */
const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';
const BASE = ALPHABET.length;

function charToDigit(ch: string | undefined): number {
  if (!ch) return 0;
  const idx = ALPHABET.indexOf(ch);
  return idx >= 0 ? idx : 0;
}

export function sortOrderBetween(before: string | null | undefined, after: string | null | undefined): string {
  const rawA = (before ?? '').trim();
  const rawB = (after ?? '').trim();
  const a = rawA.toLowerCase();
  const b = rawB.toLowerCase();

  if (!rawA && !rawB) {
    return `m${String(Date.now()).padStart(13, '0')}`;
  }
  if (!rawA && rawB) {
    // Generate a compact lowercase key strictly smaller than rawB in ASCII order
    for (let i = 0; i < rawB.length; i++) {
      const ch = rawB[i];
      const idx = ALPHABET.indexOf(ch);
      if (idx > 1) {
        return rawB.slice(0, i).toLowerCase() + ALPHABET[idx - 1];
      }
      if (idx === 1) {
        return rawB.slice(0, i).toLowerCase() + '0y';
      }
      if (ch >= 'A' && ch <= 'Z') {
        // In ASCII '9' (57) < 'A' (65) <= ch, preserving strict ASCII order and lowercase alphabet
        return rawB.slice(0, i).toLowerCase() + '9';
      }
    }
    return '0'.repeat(rawB.length) + 'y';
  }
  if (a && !b) {
    // Generate a key strictly greater than a
    const last = charToDigit(a[a.length - 1]);
    if (last < BASE - 2) {
      return a.slice(0, -1) + ALPHABET[last + 1];
    }
    return a + 'i';
  }

  // Both a and b exist; ensure a < b
  if (a >= b) {
    return `${a}i`;
  }

  let prefix = '';
  const maxLen = Math.max(a.length, b.length) + 1;
  for (let i = 0; i < maxLen; i++) {
    const da = i < a.length ? charToDigit(a[i]) : 0;
    const db = i < b.length ? charToDigit(b[i]) : BASE;
    if (da === db) {
      prefix += ALPHABET[da];
      continue;
    }
    if (db - da > 1) {
      return prefix + ALPHABET[Math.floor((da + db) / 2)];
    }
    // Adjacent digits (db - da === 1): keep da and scan past any trailing 'z' digits in a
    prefix += ALPHABET[da];
    let j = i + 1;
    while (j < a.length && charToDigit(a[j]) === BASE - 1) {
      prefix += ALPHABET[BASE - 1];
      j += 1;
    }
    const nextA = j < a.length ? charToDigit(a[j]) : 0;
    return prefix + ALPHABET[Math.floor((nextA + BASE) / 2)];
  }
  return `${a}i`;
}
