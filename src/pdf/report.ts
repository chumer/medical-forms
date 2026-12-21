import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { answerText, computeScores, editionText as text, fieldMap, SCORING } from '../core/model';
import type { Item, TableItem } from '../core/types';
import { formatDate, fullName, stampLines, type ValueContext } from '../core/values';
import { embedFonts, type UnicodeFonts } from './fonts';
import { A4, BLACK, FOOTER_GREY, GREY, INK, MARGIN } from './layout';
import { sanitize, wrap } from './text';

const LABELS = {
  de: { noAnswer: '—', scores: 'Auswertung', page: 'Seite', source: 'Quelle' },
  en: { noAnswer: '—', scores: 'Scores', page: 'Page', source: 'Source' },
};
const WIDTH = A4.width - 2 * MARGIN;
/** Each nesting level (a question inside a group) is indented by this much. */
const INDENT = 12;

/**
 * Generated report: every question with its answer, in the output language.
 * Used for forms without a PDF template and as a language-independent summary.
 */
export async function generateReport(
  ctx: ValueContext, footer: string[] = [], fonts?: UnicodeFonts, missing?: Set<string>,
): Promise<Uint8Array> {
  const { form, answers, lang } = ctx;
  const edition = form.editions[lang];
  if (!edition) throw new Error(`${form.id}: no ${lang} edition`);
  const L = LABELS[lang];
  const fieldsByPath = fieldMap(form);

  const doc = await PDFDocument.create();
  const { regular, bold } = await embedFonts(doc, [
    ...Object.values(answers), fullName(ctx.profile), ...footer,
    JSON.stringify([form.items, form.optionSets, form.scores, edition]),
  ], fonts);

  // A cursor that moves down the page and starts a new page when the next piece does not fit.
  let page: PDFPage = doc.addPage([A4.width, A4.height]);
  let y = A4.height - MARGIN;
  const ensure = (height: number) => {
    if (y - height >= MARGIN) return;
    page = doc.addPage([A4.width, A4.height]);
    y = A4.height - MARGIN;
  };
  const gap = (height: number) => { y -= height; };
  const para = (content: string, font: PDFFont, size: number, indent = 0, color = BLACK) => {
    for (const line of wrap(font, sanitize(font, content, missing), size, WIDTH - indent)) {
      ensure(size * 1.3);
      page.drawText(line, { x: MARGIN + indent, y: y - size, size, font, color });
      y -= size * 1.3;
    }
  };

  const tableRow = (cells: string[], font: PDFFont) => {
    const columnWidth = WIDTH / cells.length;
    const wrapped = cells.map((c) => wrap(font, sanitize(font, c, missing), 8, columnWidth - 4));
    const height = Math.max(...wrapped.map((lines) => lines.length)) * 10 + 2;
    ensure(height);
    wrapped.forEach((lines, column) => lines.forEach((line, i) =>
      page.drawText(line, { x: MARGIN + column * columnWidth, y: y - 8 - i * 10, size: 8, font })));
    const ruleY = y - height + 1;
    page.drawLine({ start: { x: MARGIN, y: ruleY }, end: { x: MARGIN + WIDTH, y: ruleY }, thickness: 0.3, color: rgb(0.7, 0.7, 0.7) });
    y -= height;
  };
  const table = (item: TableItem, path: string) => {
    const columnLabel = (c: TableItem['columns'][number]) => text(c.label, lang) + (c.unit ? ` (${text(c.unit, lang)})` : '');
    tableRow([text(item.rowHeader, lang), ...item.columns.map(columnLabel)], bold);
    for (const row of item.rows) {
      if ('heading' in row) {
        gap(2);
        para(text(row.heading, lang), bold, 8);
      } else {
        tableRow([text(row.label, lang), ...item.columns.map((c) => answers[`${path}.${row.id}.${c.id}`] ?? '')], regular);
      }
    }
  };

  /** The answer as printed: option label with its description, formatted date, number with unit. */
  const answerOf = (item: Item, path: string): string => {
    const field = fieldsByPath.get(path)!;
    const raw = answers[path];
    let answer = field.kind === 'date' ? formatDate(raw, lang) : answerText(field, raw, lang);
    if (field.kind === 'choice') {
      const option = field.options.find((o) => o.value === raw);
      if (option?.description) answer += ` – ${text(option.description, lang)}`;
    }
    if (item.type === 'number' && item.unit && answer) answer += ` ${text(item.unit, lang)}`;
    return answer;
  };

  const walk = (items: Item[], prefix: string, depth: number) => {
    for (const item of items) {
      const path = prefix + item.id;
      const indent = depth * INDENT;
      switch (item.type) {
        case 'info':
          if (!text(item.text, lang)) break;
          // A labelled instruction ("Frequency: …") keeps its label, as on the web form.
          if (text(item.label, lang)) para(text(item.label, lang), bold, 9, indent, GREY);
          para(text(item.text, lang), regular, 9, indent, GREY);
          gap(6);
          break;
        case 'group':
          if (item.label) para(text(item.label, lang), bold, 10, indent);
          walk(item.items, path + '.', depth + 1);
          gap(4);
          break;
        case 'table':
          if (item.label) para(text(item.label, lang), bold, 10, indent);
          table(item, path);
          gap(8);
          break;
        default:
          if (item.label) para(text(item.label, lang), regular, 10, indent);
          para(answerOf(item, path) || L.noAnswer, bold, 10, indent + INDENT, INK);
          gap(5);
      }
    }
  };

  para(edition.title, bold, 16);
  gap(4);
  for (const line of stampLines(ctx)) para(line, regular, 9, 0, GREY);
  gap(10);
  walk(form.items, '', 0);

  if (SCORING && form.scores?.length) {
    const scores = computeScores(form, answers);
    gap(6);
    para(L.scores, bold, 12);
    for (const s of form.scores) {
      para(`${text(s.label, lang)}: ${scores[s.id] ?? L.noAnswer}`, bold, 10);
      if (s.note) para(text(s.note, lang), regular, 8, 0, GREY);
    }
  }

  gap(12);
  para(`${L.source}: ${edition.attribution}`, regular, 7.5, 0, rgb(0.35, 0.35, 0.35));

  const pages = doc.getPages();
  // Centred below the bottom margin; a long footer (dates, who helped) takes a second line.
  pages.forEach((p, i) => {
    const lines = wrap(regular, sanitize(regular, [...footer, `${L.page} ${i + 1}/${pages.length}`].join(' · ')), 7, WIDTH);
    lines.forEach((line, n) => {
      const width = regular.widthOfTextAtSize(line, 7);
      p.drawText(line, { x: (A4.width - width) / 2, y: 20 + (lines.length - 1 - n) * 9, size: 7, font: regular, color: FOOTER_GREY });
    });
  });
  return doc.save();
}
