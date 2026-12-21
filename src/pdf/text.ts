import type { PDFFont } from 'pdf-lib';

/** Symbols the built-in font lacks but that can be written with what it has. */
export const REPLACEMENTS: Record<string, string> = {
  '\u2264': '<=', '\u2265': '>=', '\u2192': '->', '\u2010': '-', '\u2011': '-', '\u2212': '-',
  '\u00a0': ' ', '\u2009': ' ', '\u202f': ' ', '\u2610': '[ ]', '\u2612': '[x]', '\u2713': 'x',
};

/** Line height of fitted text, as a multiple of the font size. */
export const LINE_HEIGHT = 1.15;
const MIN_FONT_SIZE = 4;

// Right-to-left scripts would need shaping and reordering, which pdf-lib does not do.
const RTL = /[\p{Script=Arabic}\p{Script=Hebrew}]/u;

const charsets = new WeakMap<PDFFont, Set<number>>();

/** Replace characters the font cannot write (see fonts.ts for when a Unicode font is used). */
export function sanitize(font: PDFFont, text: string, missing?: Set<string>): string {
  let supported = charsets.get(font);
  if (!supported) charsets.set(font, supported = new Set(font.getCharacterSet()));
  let out = '';
  for (const ch of text.normalize('NFC')) {
    if (ch === '\n' || (supported.has(ch.codePointAt(0)!) && !RTL.test(ch))) out += ch;
    else if (ch in REPLACEMENTS) out += REPLACEMENTS[ch];
    else { out += '?'; missing?.add(ch); }
  }
  return out;
}

/** Greedy word wrap; words longer than the width are broken. */
export function wrap(font: PDFFont, text: string, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= width) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      // The word alone is too wide: break it into pieces that fit.
      let rest = word;
      while (font.widthOfTextAtSize(rest, size) > width && rest.length > 1) {
        let n = rest.length - 1;
        while (n > 1 && font.widthOfTextAtSize(rest.slice(0, n), size) > width) n--;
        lines.push(rest.slice(0, n));
        rest = rest.slice(n);
      }
      line = rest;
    }
    lines.push(line);
  }
  return lines;
}

/**
 * Largest font size <= max for which the wrapped text fits the box. Text that does not fit even
 * at the smallest size is cut off after the last line that fits.
 */
export function fit(font: PDFFont, text: string, max: number, width: number, height: number) {
  for (let size = max; size >= MIN_FONT_SIZE; size -= 0.5) {
    const lines = wrap(font, text, size, width);
    if (lines.length * size * LINE_HEIGHT <= height + 0.01) return { size, lines };
  }
  const maxLines = Math.max(1, Math.floor(height / (MIN_FONT_SIZE * LINE_HEIGHT)));
  return { size: MIN_FONT_SIZE, lines: wrap(font, text, MIN_FONT_SIZE, width).slice(0, maxLines) };
}
