import { PDFDocument, rgb, type PDFFont } from 'pdf-lib';
import { embedFonts, type UnicodeFonts } from './fonts';
import { A4, BLACK, MARGIN } from './layout';
import { sanitize, wrap } from './text';

export interface CoverRow {
  /** Short name, e.g. "PHQ-9". */
  name: string;
  /** Full title as printed on the form. */
  title: string;
  /** e.g. "9 von 10 beantwortet am 14.01.2026" or "nicht ausgefüllt". */
  state: string;
}

export interface CoverData {
  title: string;
  /** "Name: …", "Geburtsdatum: …", "PDF erstellt am: …" */
  lines: string[];
  heading: string;
  rows: CoverRow[];
  footer: string[];
}

const WIDTH = A4.width - 2 * MARGIN;
/** Width of the right-hand column that says how completely a questionnaire was filled in. */
const STATE_WIDTH = 150;
const GREY = rgb(0.35, 0.35, 0.35);
const RULE = rgb(0.75, 0.75, 0.75);

/**
 * First page of a combined PDF: who filled in what, and how completely. It lists and counts;
 * it does not evaluate answers. Lets a practice see at a glance what the file contains.
 */
export async function coverPage(data: CoverData, fonts?: UnicodeFonts, missing?: Set<string>): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const texts = [data.title, data.heading, ...data.lines, ...data.footer, ...data.rows.flatMap((r) => [r.name, r.title, r.state])];
  const { regular, bold } = await embedFonts(doc, texts, fonts);
  const page = doc.addPage([A4.width, A4.height]);

  let y = A4.height - MARGIN;
  /** Draws wrapped text below `y` and returns its height; the caller moves `y`. */
  const draw = (content: string, font: PDFFont, size: number, x = MARGIN, maxWidth = WIDTH, color = BLACK) => {
    const lines = wrap(font, sanitize(font, content, missing), size, maxWidth);
    lines.forEach((line, i) => page.drawText(line, { x, y: y - size - i * size * 1.3, size, font, color }));
    return lines.length * size * 1.3;
  };
  const rule = () => page.drawLine({ start: { x: MARGIN, y }, end: { x: MARGIN + WIDTH, y }, thickness: 0.4, color: RULE });

  y -= draw(data.title, bold, 18) + 8;
  for (const line of data.lines) y -= draw(line, regular, 11);
  y -= 22;
  y -= draw(data.heading, bold, 12) + 6;

  const stateX = MARGIN + WIDTH - STATE_WIDTH;
  const nameWidth = stateX - MARGIN - 12;
  for (const row of data.rows) {
    rule();
    y -= 6;
    // Name and state start on one line; the title follows below the name. The state may take
    // several lines ("9 von 10 beantwortet vom 12.01.2026 bis 14.01.2026").
    const top = y;
    const stateHeight = draw(row.state, regular, 10, stateX, STATE_WIDTH);
    y -= draw(row.name, bold, 11, MARGIN, nameWidth);
    y -= draw(row.title, regular, 9, MARGIN, nameWidth, GREY);
    y = Math.min(y, top - stateHeight) - 6;
  }
  rule();

  // Footer lines stand at the bottom margin, the last line lowest.
  let footerY = MARGIN;
  for (const line of [...data.footer].reverse()) {
    for (const wrapped of wrap(regular, sanitize(regular, line, missing), 8, WIDTH).reverse()) {
      page.drawText(wrapped, { x: MARGIN, y: footerY, size: 8, font: regular, color: GREY });
      footerY += 11;
    }
  }
  return doc.save();
}
