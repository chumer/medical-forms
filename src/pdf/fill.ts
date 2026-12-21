import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import type { Box, ChoiceTarget, TemplateMap, TextTarget } from '../core/types';
import { valueFor, type ValueContext } from '../core/values';
import { embedFonts, type UnicodeFonts } from './fonts';
import { FOOTER_GREY, INK } from './layout';
import { fit, LINE_HEIGHT, sanitize, wrap } from './text';

const DEBUG = rgb(0.9, 0.1, 0.1);
const DEFAULT_FONT_SIZE = 10;

export interface FillOptions {
  /** Outline every target and print its key; used to verify maps. */
  debug?: boolean;
  /** Small footer lines on the last page (attribution, "completed digitally …"). */
  footer?: string[];
  /** Used when a name or answer has characters the built-in font cannot write. */
  fonts?: UnicodeFonts;
  /** Receives characters that could not be written at all (printed as "?"). */
  missing?: Set<string>;
}

/**
 * Draw answers onto the original PDF according to the template map.
 * Map coordinates are top-left based; pdf-lib is bottom-left based.
 */
export async function fillTemplate(
  templateBytes: Uint8Array | ArrayBuffer,
  map: TemplateMap,
  ctx: ValueContext,
  options: FillOptions = {},
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(templateBytes);
  const pages = doc.getPages();
  if (pages.length !== map.pages) {
    throw new Error(`${ctx.form.id}: template has ${pages.length} pages, map expects ${map.pages}`);
  }
  // The font depends on the characters to write, so all texts are needed before drawing.
  const written = Object.entries(map.fields).filter(([, t]) => t.kind !== 'choice').map(([key]) => valueFor(key, ctx));
  const { regular: font } = await embedFonts(doc, [...written, ...(options.footer ?? [])], options.fonts);

  for (const [key, target] of Object.entries(map.fields)) {
    if (target.kind === 'choice') {
      for (const [optionValue, box] of Object.entries(target.options)) {
        const page = pages[box.page];
        if (options.debug) outline(page, box, `${key}=${optionValue}`, font);
        if (optionValue === ctx.answers[key]) drawMark(page, box, target.mark);
      }
      continue;
    }
    const page = pages[target.page];
    if (options.debug) outline(page, target, key, font);
    const text = valueFor(key, ctx);
    const fontSize = target.fontSize ?? map.fontSize ?? DEFAULT_FONT_SIZE;
    if (text) drawText(page, target, sanitize(font, text, options.missing), font, fontSize);
  }

  const keep = map.keepPages ?? pages.map((_, i) => i);
  if (options.footer?.length) drawFooter(pages[keep[keep.length - 1]], options.footer, font);
  if (!map.keepPages) return doc.save();
  // Only the questionnaire pages (no cover, licence or manual pages). Copying them into a new
  // document also leaves the other pages' images and fonts behind.
  const out = await PDFDocument.create();
  for (const p of await out.copyPages(doc, keep)) out.addPage(p);
  return out.save();
}

/** Concatenate PDFs (e.g. all forms of a bundle). */
export async function mergePdfs(parts: Uint8Array[]): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  for (const bytes of parts) {
    const src = await PDFDocument.load(bytes);
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((p) => out.addPage(p));
  }
  return out.save();
}

function toPdfRect(page: PDFPage, [x0, y0, x1, y1]: Box['rect']) {
  // Map coordinates are relative to the visible (crop) box, which need not start at 0,0.
  const box = page.getCropBox();
  return { x: box.x + x0, y: box.y + box.height - y1, width: x1 - x0, height: y1 - y0 };
}

function drawMark(page: PDFPage, box: Box, mark: ChoiceTarget['mark'] = 'cross') {
  if (mark === 'check') drawCheck(page, box);
  else if (mark === 'circle') drawCircle(page, box);
  else drawCross(page, box);
}

function drawCross(page: PDFPage, box: Box) {
  const r = toPdfRect(page, box.rect);
  // Square centred in the box so glyph boxes (taller than wide) get a symmetric cross.
  const s = Math.min(r.width, r.height) * 0.75;
  const cx = r.x + r.width / 2;
  const cy = r.y + r.height / 2;
  const t = Math.max(1, s / 7);
  page.drawLine({ start: { x: cx - s / 2, y: cy - s / 2 }, end: { x: cx + s / 2, y: cy + s / 2 }, thickness: t, color: INK });
  page.drawLine({ start: { x: cx - s / 2, y: cy + s / 2 }, end: { x: cx + s / 2, y: cy - s / 2 }, thickness: t, color: INK });
}

function drawCircle(page: PDFPage, box: Box) {
  const r = toPdfRect(page, box.rect);
  page.drawEllipse({
    x: r.x + r.width / 2, y: r.y + r.height / 2, xScale: r.width / 2 + 2, yScale: r.height / 2 + 1.5,
    borderColor: INK, borderWidth: 1.2, opacity: 0,
  });
}

function drawCheck(page: PDFPage, box: Box) {
  const r = toPdfRect(page, box.rect);
  const s = Math.min(r.width, r.height) * 0.8;
  const cx = r.x + r.width / 2;
  const cy = r.y + r.height / 2;
  const t = Math.max(1, s / 7);
  const a = { x: cx - s / 2, y: cy };
  const b = { x: cx - s / 8, y: cy - s / 2 };
  const c = { x: cx + s / 2, y: cy + s / 2 };
  page.drawLine({ start: a, end: b, thickness: t, color: INK });
  page.drawLine({ start: b, end: c, thickness: t, color: INK });
}

function drawText(page: PDFPage, target: TextTarget, text: string, font: PDFFont, maxSize: number) {
  const r = toPdfRect(page, target.rect);
  const { size, lines } = fit(font, text, maxSize, r.width, r.height);
  // Single lines are vertically centred (cap height ~0.7em), multi-line blocks start at the top.
  let y = lines.length === 1 ? r.y + (r.height - size * 0.7) / 2 : r.y + r.height - size * 0.9;
  for (const line of lines) {
    const w = font.widthOfTextAtSize(line, size);
    const x = target.align === 'center' ? r.x + (r.width - w) / 2 : target.align === 'right' ? r.x + r.width - w : r.x;
    page.drawText(line, { x, y, size, font, color: INK });
    y -= size * LINE_HEIGHT;
  }
}

/** Small centred lines at the bottom of a page, the last line lowest. */
function drawFooter(page: PDFPage, footer: string[], font: PDFFont) {
  const size = 6.5;
  const box = page.getCropBox();
  const lines = footer.flatMap((l) => wrap(font, sanitize(font, l), size, page.getWidth() - 60));
  lines.forEach((line, i) => {
    const width = font.widthOfTextAtSize(line, size);
    const fromBottom = lines.length - 1 - i;
    page.drawText(line, {
      x: box.x + (box.width - width) / 2, y: box.y + 8 + fromBottom * (size + 1.5), size, font, color: FOOTER_GREY,
    });
  });
}

function outline(page: PDFPage, box: Box, label: string, font: PDFFont) {
  const r = toPdfRect(page, box.rect);
  page.drawRectangle({ ...r, borderColor: DEBUG, borderWidth: 0.5, opacity: 0, borderOpacity: 0.8 });
  page.drawText(sanitize(font, label), { x: r.x, y: r.y + r.height + 0.5, size: 3.5, font, color: DEBUG });
}
