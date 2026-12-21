import { StandardFonts, type PDFDocument, type PDFFont } from 'pdf-lib';
import { REPLACEMENTS } from './text';

/** Loaders for a font that covers more than Western European text (DejaVu Sans). */
export interface UnicodeFonts {
  regular: () => Promise<Uint8Array>;
  bold: () => Promise<Uint8Array>;
}

/**
 * Fonts for writing onto a PDF. The built-in Helvetica needs no download but only knows
 * Western European characters; a name like "Łukasz Şahin" or "Иван" would lose letters.
 * If any text needs more, the Unicode font is loaded and embedded (only the glyphs used).
 */
export async function embedFonts(
  doc: PDFDocument, texts: string[], unicode?: UnicodeFonts,
): Promise<{ regular: PDFFont; bold: PDFFont }> {
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const known = new Set(regular.getCharacterSet());
  const writable = (ch: string) => /[\n\r\t]/.test(ch) || known.has(ch.codePointAt(0)!) || ch in REPLACEMENTS;
  const needsMore = texts.some((t) => [...t.normalize('NFC')].some((ch) => !writable(ch)));
  if (!needsMore || !unicode) return { regular, bold: await doc.embedFont(StandardFonts.HelveticaBold) };
  const fontkit = (await import('@pdf-lib/fontkit')).default;
  doc.registerFontkit(fontkit);
  const [r, b] = await Promise.all([unicode.regular(), unicode.bold()]);
  return { regular: await doc.embedFont(r, { subset: true }), bold: await doc.embedFont(b, { subset: true }) };
}
