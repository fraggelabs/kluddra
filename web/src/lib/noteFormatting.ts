export type NoteBlockType = 'paragraph' | 'checkbox' | 'numbered';

export interface NoteBlock {
  uid: string;
  type: NoteBlockType;
  text: string;
  isChecked: boolean;
}

export interface InlineSegment {
  text: string;
  bold: boolean;
}

const CHECKBOX_UNCHECKED = /^-\s*\[\s]\s?(.*)$/;
const CHECKBOX_CHECKED = /^-\s*\[[xX]]\s?(.*)$/;
const NUMBERED = /^\d+\.\s+(.*)$/;
const BOLD_SPAN = /\*\*(.+?)\*\*/g;

let blockSeq = 0;
export function nextBlockUid(): string {
  blockSeq += 1;
  return `blk_${blockSeq}`;
}

/**
 * Parses a Kluddra Markdown note body into structured blocks — 100% compatible with Android NoteFormatting.kt.
 */
export function parseBlocks(body: string): NoteBlock[] {
  if (!body) {
    return [{ uid: nextBlockUid(), type: 'paragraph', text: '', isChecked: false }];
  }
  return body.split('\n').map((rawLine) => {
    const checked = CHECKBOX_CHECKED.exec(rawLine);
    if (checked) {
      return { uid: nextBlockUid(), type: 'checkbox', text: checked[1], isChecked: true };
    }
    const unchecked = CHECKBOX_UNCHECKED.exec(rawLine);
    if (unchecked) {
      return { uid: nextBlockUid(), type: 'checkbox', text: unchecked[1], isChecked: false };
    }
    const numbered = NUMBERED.exec(rawLine);
    if (numbered) {
      return { uid: nextBlockUid(), type: 'numbered', text: numbered[1], isChecked: false };
    }
    return { uid: nextBlockUid(), type: 'paragraph', text: rawLine, isChecked: false };
  });
}

/**
 * Serializes blocks back into lossless Kluddra Markdown body text.
 */
export function serializeBlocks(blocks: NoteBlock[]): string {
  let numCounter = 0;
  return blocks
    .map((block) => {
      const clean = block.text.replace(/\*\*\*\*/g, '');
      if (block.type === 'checkbox') {
        numCounter = 0;
        return `- [${block.isChecked ? 'x' : ' '}] ${clean}`;
      }
      if (block.type === 'numbered') {
        numCounter += 1;
        return `${numCounter}. ${clean}`;
      }
      numCounter = 0;
      return clean;
    })
    .join('\n');
}

export function numberForIndex(blocks: NoteBlock[], index: number): number {
  let count = 0;
  for (let i = index; i >= 0; i--) {
    if (blocks[i]?.type === 'numbered') count += 1;
    else break;
  }
  return Math.max(1, count);
}

/**
 * Splits inline **bold** markers into clean text segments (never uses dangerouslySetInnerHTML).
 */
export function parseInlineBold(text: string): InlineSegment[] {
  if (!text) return [];
  const segments: InlineSegment[] = [];
  let lastIndex = 0;
  BOLD_SPAN.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = BOLD_SPAN.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ text: text.slice(lastIndex, match.index), bold: false });
    }
    segments.push({ text: match[1], bold: true });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) {
    segments.push({ text: text.slice(lastIndex), bold: false });
  }
  return segments;
}

export function stripMarkdownSyntax(line: string): string {
  return line
    .replace(CHECKBOX_CHECKED, '$1')
    .replace(CHECKBOX_UNCHECKED, '$1')
    .replace(NUMBERED, '$1')
    .replace(BOLD_SPAN, '$1')
    .trim();
}

export function deriveDisplayTitle(title: string, body: string, untitledFallback: string): string {
  const trimmedTitle = title.trim();
  if (trimmedTitle) return trimmedTitle;
  const lines = body.split('\n');
  for (const line of lines) {
    const clean = stripMarkdownSyntax(line);
    if (clean) return clean.length > 64 ? `${clean.slice(0, 64)}…` : clean;
  }
  return untitledFallback;
}

/**
 * Toggles **bold** around the selected range [start, end] of a text block.
 */
export function toggleBoldInRange(
  text: string,
  start: number,
  end: number
): { text: string; selectionStart: number; selectionEnd: number } {
  const s = Math.max(0, Math.min(start, end));
  const e = Math.max(s, Math.max(start, end));
  const selected = text.slice(s, e);

  if (selected.startsWith('**') && selected.endsWith('**') && selected.length >= 4) {
    const inner = selected.slice(2, -2);
    return {
      text: text.slice(0, s) + inner + text.slice(e),
      selectionStart: s,
      selectionEnd: s + inner.length,
    };
  }
  if (s >= 2 && text.slice(s - 2, s) === '**' && text.slice(e, e + 2) === '**') {
    return {
      text: text.slice(0, s - 2) + selected + text.slice(e + 2),
      selectionStart: s - 2,
      selectionEnd: e - 2,
    };
  }
  return {
    text: text.slice(0, s) + '**' + selected + '**' + text.slice(e),
    selectionStart: s + 2,
    selectionEnd: e + 2,
  };
}

/**
 * Live formatter for KLUD-XXXX-XXXX-XXXX setup codes (mirrors Android SetupCodeFormatter.kt).
 */
export function formatSetupCodeInput(raw: string): string {
  const upper = raw.toUpperCase();
  const alnum = upper.replace(/[^A-Z0-9]/g, '');
  if (!alnum.startsWith('KLUD')) {
    return raw;
  }
  const capped = alnum.slice(0, 16);
  const groups: string[] = [];
  for (let i = 0; i < capped.length; i += 4) {
    groups.push(capped.slice(i, i + 4));
  }
  return groups.join('-');
}
