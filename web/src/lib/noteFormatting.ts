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

export interface NotePreview {
  blocks: NoteBlock[];
  hasMoreBlocks: boolean;
}

/**
 * Extracts up to [maxBlocks] visible preview blocks for NoteCard along with whether
 * additional non-empty lines exist beyond the preview slice.
 */
export function extractNotePreview(title: string, body: string, maxBlocks = 12): NotePreview {
  const hasExplicitTitle = title.trim().length > 0;
  const allBlocks = parseBlocks(body).filter(
    (b) => b.text.trim().length > 0 || b.type !== 'paragraph'
  );
  const startIdx = hasExplicitTitle ? 0 : 1;
  const blocks = allBlocks.slice(startIdx, startIdx + maxBlocks);
  const hasMoreBlocks = allBlocks.length > startIdx + maxBlocks;
  return { blocks, hasMoreBlocks };
}

/**
 * Estimates relative visual height of a NoteCard in line units so 2-column masonry
 * can place each next note into the shorter column without leaving dead vertical space.
 * Mirrors the unified 176px max-height of .note-card-content.
 */
export function estimateCardWeight(title: string, body: string, untitledFallback: string): number {
  const displayTitle = deriveDisplayTitle(title, body, untitledFallback);
  const { blocks } = extractNotePreview(title, body, 12);

  let contentUnits = displayTitle.length > 20 ? 2.6 : 1.3;
  for (const block of blocks) {
    const charsPerLine = block.type === 'paragraph' ? 23 : 19;
    const wrapped = Math.max(1, Math.ceil(block.text.length / charsPerLine));
    contentUnits += wrapped + 0.25;
  }
  // Cap combined header + body height uniformly to mirror .note-card-content max-height: 176px
  return 3.3 + Math.min(9.2, contentUnits);
}

/**
 * Distributes sorted notes into 2 balanced masonry columns (shortest-column greedy),
 * preserving natural top-to-bottom order with zero row-alignment dead space.
 */
export function splitIntoMasonryColumns<T extends { title: string; body: string }>(
  items: T[],
  untitledFallback: string
): [T[], T[]] {
  const left: T[] = [];
  const right: T[] = [];
  let leftHeight = 0;
  let rightHeight = 0;

  for (const item of items) {
    const w = estimateCardWeight(item.title, item.body, untitledFallback);
    if (leftHeight <= rightHeight) {
      left.push(item);
      leftHeight += w;
    } else {
      right.push(item);
      rightHeight += w;
    }
  }
  return [left, right];
}

type ColorFamily = 'purple' | 'warm' | 'yellow' | 'green' | 'blue' | 'neutral';

const AUTO_COLOR_PALETTE = [
  'lavender',
  'butter',
  'sky',
  'rose',
  'pistachio',
  'peach',
  'aqua',
  'lilac',
  'lemon',
  'periwinkle',
  'salmon',
  'mint',
  'sand',
  'sage',
] as const;

export type AutoNoteColorKey = (typeof AUTO_COLOR_PALETTE)[number];

const COLOR_FAMILY: Record<string, ColorFamily> = {
  lavender: 'purple',
  lilac: 'purple',
  rose: 'warm',
  salmon: 'warm',
  peach: 'warm',
  butter: 'yellow',
  lemon: 'yellow',
  sand: 'yellow',
  pistachio: 'green',
  sage: 'green',
  mint: 'green',
  aqua: 'blue',
  sky: 'blue',
  periwinkle: 'blue',
  neutral: 'neutral',
};

/**
 * Picks a visually distinct color for a new note (mirrors Android NoteColor.pickAvoidingNeighbors):
 * advances forward from lastAutoColorKey around a high-contrast ring while avoiding both exact
 * colors and visually similar hue families of the top neighboring unpinned notes.
 */
export function pickSmartAutoColor(
  neighborColorKeys: string[],
  lastAutoColorKey?: string | null
): AutoNoteColorKey {
  const norm = (k?: string | null) => (k ?? '').trim().toLowerCase();
  const isAuto = (k: string): k is AutoNoteColorKey =>
    (AUTO_COLOR_PALETTE as readonly string[]).includes(k);

  const lastKey = norm(lastAutoColorKey);
  const lastAuto = isAuto(lastKey) ? lastKey : null;

  const neighbors = neighborColorKeys
    .slice(0, 3)
    .map(norm)
    .filter(isAuto);

  const forbiddenColors = new Set<string>(neighbors);
  if (lastAuto) forbiddenColors.add(lastAuto);

  const forbiddenFamilies = new Set<ColorFamily>();
  for (const n of neighbors.slice(0, 2)) {
    forbiddenFamilies.add(COLOR_FAMILY[n]);
  }
  if (lastAuto) forbiddenFamilies.add(COLOR_FAMILY[lastAuto]);

  const startIdx = lastAuto ? (AUTO_COLOR_PALETTE.indexOf(lastAuto) + 1) % AUTO_COLOR_PALETTE.length : 0;
  const ring: AutoNoteColorKey[] = [];
  for (let i = 0; i < AUTO_COLOR_PALETTE.length; i++) {
    ring.push(AUTO_COLOR_PALETTE[(startIdx + i) % AUTO_COLOR_PALETTE.length]);
  }

  const tier1 = ring.find((c) => !forbiddenColors.has(c) && !forbiddenFamilies.has(COLOR_FAMILY[c]));
  if (tier1) return tier1;

  const tier2 = ring.find(
    (c) => !forbiddenColors.has(c) && (!lastAuto || COLOR_FAMILY[c] !== COLOR_FAMILY[lastAuto])
  );
  if (tier2) return tier2;

  const immediate = neighbors[0] ?? null;
  return ring.find((c) => c !== lastAuto && c !== immediate) ?? ring.find((c) => c !== lastAuto) ?? 'lavender';
}
