import { describe, expect, it } from 'vitest';
import {
  deriveDisplayTitle,
  formatSetupCodeInput,
  numberForIndex,
  parseBlocks,
  parseInlineBold,
  serializeBlocks,
  toggleBoldInRange,
} from './noteFormatting';

describe('noteFormatting (Android NoteFormatting.kt parity)', () => {
  it('round-trips paragraphs, checklists, and numbered lists identically to Android', () => {
    const body = [
      '- [x] Pack **wool sweaters**',
      '- [ ] Board games & cards',
      '1. Boil rigatoni **al dente**',
      '2. Toss with lemon zest',
      'Regular note line',
    ].join('\n');

    const blocks = parseBlocks(body);
    expect(blocks).toHaveLength(5);
    expect(blocks[0]).toMatchObject({ type: 'checkbox', isChecked: true, text: 'Pack **wool sweaters**' });
    expect(blocks[1]).toMatchObject({ type: 'checkbox', isChecked: false, text: 'Board games & cards' });
    expect(blocks[2]).toMatchObject({ type: 'numbered', text: 'Boil rigatoni **al dente**' });
    expect(blocks[3]).toMatchObject({ type: 'numbered', text: 'Toss with lemon zest' });
    expect(blocks[4]).toMatchObject({ type: 'paragraph', text: 'Regular note line' });
    expect(numberForIndex(blocks, 2)).toBe(1);
    expect(numberForIndex(blocks, 3)).toBe(2);

    expect(serializeBlocks(blocks)).toBe(body);
  });

  it('parses inline bold segments without HTML injection', () => {
    const segs = parseInlineBold('Buy **oat milk** and **lemons** today');
    expect(segs).toEqual([
      { text: 'Buy ', bold: false },
      { text: 'oat milk', bold: true },
      { text: ' and ', bold: false },
      { text: 'lemons', bold: true },
      { text: ' today', bold: false },
    ]);
  });

  it('toggles bold wrapping and unwrapping cleanly', () => {
    const wrapped = toggleBoldInRange('Hello world', 6, 11);
    expect(wrapped.text).toBe('Hello **world**');
    const unwrapped = toggleBoldInRange(wrapped.text, wrapped.selectionStart, wrapped.selectionEnd);
    expect(unwrapped.text).toBe('Hello world');
  });

  it('derives clean titles when title is empty', () => {
    expect(deriveDisplayTitle('', '- [ ] **Weekend** packing list\nSecond line', 'Untitled')).toBe(
      'Weekend packing list'
    );
    expect(deriveDisplayTitle('My Title', 'Body', 'Untitled')).toBe('My Title');
  });

  it('formats KLUD setup codes to uppercase with hyphens and leaves custom tokens untouched', () => {
    expect(formatSetupCodeInput('kludabcd1234efgh')).toBe('KLUD-ABCD-1234-EFGH');
    expect(formatSetupCodeInput('myCustomSecretToken')).toBe('myCustomSecretToken');
  });
});
