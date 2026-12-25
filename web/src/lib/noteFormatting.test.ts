import { describe, expect, it } from 'vitest';
import {
  deriveDisplayTitle,
  extractNotePreview,
  formatSetupCodeInput,
  numberForIndex,
  parseBlocks,
  parseInlineBold,
  pickSmartAutoColor,
  serializeBlocks,
  splitIntoMasonryColumns,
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

  it('extracts preview blocks and accurately reports hasMoreBlocks', () => {
    const short = extractNotePreview('Short', 'Line 1\nLine 2\nLine 3', 4);
    expect(short.blocks).toHaveLength(3);
    expect(short.hasMoreBlocks).toBe(false);

    const exact = extractNotePreview('Exact', '1. One\n2. Two\n3. Three\n4. Four', 4);
    expect(exact.blocks).toHaveLength(4);
    expect(exact.hasMoreBlocks).toBe(false);

    const long = extractNotePreview('Long', '1. One\n2. Two\n3. Three\n4. Four\n5. Five', 4);
    expect(long.blocks).toHaveLength(4);
    expect(long.hasMoreBlocks).toBe(true);
  });

  it('balances masonry columns by shortest column without dead vertical gaps', () => {
    const items = [
      { id: 'tall', title: 'Tall note', body: '1. Long item one\n2. Long item two\n3. Long item three\n4. Long item four\n5. Extra' },
      { id: 'short1', title: 'Short 1', body: 'One line' },
      { id: 'short2', title: 'Short 2', body: 'Another short line' },
      { id: 'short3', title: 'Short 3', body: 'Third short line' },
    ];
    const [left, right] = splitIntoMasonryColumns(items, 'Untitled');
    expect(left[0].id).toBe('tall');
    expect(right[0].id).toBe('short1');
    // Because right column is shorter after 'short1', 'short2' fills right underneath 'short1'!
    expect(right[1].id).toBe('short2');
    expect(left.length + right.length).toBe(4);
  });

  it('rotates smart auto-colors across distinct hue families without repeating lastAutoColor', () => {
    const history = ['lavender', 'sky', 'rose', 'butter', 'pistachio', 'peach', 'mint', 'sand'];
    let lastAuto = 'lavender';
    for (let i = 0; i < 9; i++) {
      const next = pickSmartAutoColor(history, lastAuto);
      expect(next).not.toBe(lastAuto);
      history.unshift(next);
      if (history.length > 8) history.pop();
      lastAuto = next;
    }
  });
});
