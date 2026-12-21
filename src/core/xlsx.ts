// A table as an Excel workbook (.xlsx), written here without a library. A text file (CSV)
// opens wrongly as often as not: whether Excel splits it at ";" or "," depends on the regional
// settings of the computer, not on the file. A workbook has real columns, and its texts can
// never be run as formulas.
//
// An .xlsx is a zip archive of a few XML files. They are stored uncompressed, which needs no
// more than a checksum; a table of answers is small.

export interface SheetOptions {
  /** Name of the sheet (tab at the bottom of the window). */
  name: string;
  /** Columns (0-based) holding ISO days ("2026-01-14"): shown as dates in the reader's own format. */
  dates?: number[];
  /** Columns holding numbers ("2", "1,5"): stored as numbers, so they can be sorted and added. */
  numbers?: number[];
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const DOC_RELS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const TYPES = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

/** Cell styles, by their position in styles.xml. */
const STYLE = { text: 0, head: 1, wrapped: 2, date: 3 };
/** A column wider than this many characters wraps its text instead of growing. */
const MAX_WIDTH = 60;

const STYLES = `${XML}<styleSheet xmlns="${MAIN}">`
  + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
  + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
  + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
  + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
  + '<cellXfs count="4">'
  + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top"/></xf>'
  + '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top"/></xf>'
  + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'
  // number format 14 is "short date" in the language of the reader's Excel
  + '<xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top" horizontal="left"/></xf>'
  + '</cellXfs>'
  + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
  + '</styleSheet>';

/** Text inside XML; characters XML does not allow (control characters) are left out. */
const xmlText = (text: string) => text
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** "A", "B", … "Z", "AA": the letter of a column. */
function columnLetter(index: number): string {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}

/** An ISO day as Excel counts days (1 = 1 January 1900); undefined for anything else. */
function dayNumber(iso: string): number | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return undefined;
  const time = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  const day = new Date(time);
  if (day.getUTCMonth() !== +m[2] - 1 || day.getUTCDate() !== +m[3] || +m[1] < 1901) return undefined;
  return time / 86_400_000 + 25_569;
}

function sheetXml(rows: string[][], o: SheetOptions): string {
  const columns = Math.max(...rows.map((row) => row.length));
  const longest = Array.from({ length: columns }, (_, c) => Math.max(...rows.map((row) => (row[c] ?? '').length)));
  const cell = (value: string, r: number, c: number) => {
    const at = `r="${columnLetter(c)}${r + 1}"`;
    if (value === '') return '';
    if (r > 0 && o.dates?.includes(c)) {
      const day = dayNumber(value);
      if (day !== undefined) return `<c ${at} s="${STYLE.date}"><v>${day}</v></c>`;
    }
    if (r > 0 && o.numbers?.includes(c) && /^-?\d+([.,]\d+)?$/.test(value)) return `<c ${at} s="${STYLE.text}"><v>${value.replace(',', '.')}</v></c>`;
    const style = r === 0 ? STYLE.head : longest[c] > MAX_WIDTH || value.includes('\n') ? STYLE.wrapped : STYLE.text;
    return `<c ${at} t="inlineStr" s="${style}"><is><t xml:space="preserve">${xmlText(value)}</t></is></c>`;
  };
  const widths = longest.map((length, c) => {
    const width = o.dates?.includes(c) ? 16 : Math.min(MAX_WIDTH, Math.max(8, length + 3));
    return `<col min="${c + 1}" max="${c + 1}" width="${width}" customWidth="1"/>`;
  });
  const last = `${columnLetter(columns - 1)}${rows.length}`;
  return `${XML}<worksheet xmlns="${MAIN}">`
    // the headings stay in view while scrolling
    + '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    + `<cols>${widths.join('')}</cols>`
    + `<sheetData>${rows.map((row, r) => `<row r="${r + 1}">${row.map((value, c) => cell(value, r, c)).join('')}</row>`).join('')}</sheetData>`
    // filter arrows in the headings: one questionnaire or one person at a click
    + `<autoFilter ref="A1:${last}"/>`
    + '</worksheet>';
}

/** The workbook for a table whose first row holds the headings. */
export function xlsxFile(rows: string[][], options: SheetOptions): Uint8Array {
  // Excel allows 31 characters in a sheet name and none of \ / ? * [ ] :
  const name = options.name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Sheet1';
  return zip([
    ['[Content_Types].xml', `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/>'
      + `<Override PartName="/xl/workbook.xml" ContentType="${TYPES}.sheet.main+xml"/>`
      + `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="${TYPES}.worksheet+xml"/>`
      + `<Override PartName="/xl/styles.xml" ContentType="${TYPES}.styles+xml"/>`
      + '</Types>'],
    ['_rels/.rels', `${XML}<Relationships xmlns="${RELS}"><Relationship Id="rId1" Type="${DOC_RELS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${XML}<workbook xmlns="${MAIN}" xmlns:r="${DOC_RELS}"><sheets><sheet name="${xmlText(name)}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${XML}<Relationships xmlns="${RELS}">`
      + `<Relationship Id="rId1" Type="${DOC_RELS}/worksheet" Target="worksheets/sheet1.xml"/>`
      + `<Relationship Id="rId2" Type="${DOC_RELS}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', STYLES],
    ['xl/worksheets/sheet1.xml', sheetXml(rows, options)],
  ]);
}

// ---------------------------------------------------------------- zip archive, files stored as they are

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function zip(files: [name: string, content: string][]): Uint8Array {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;
  /** Little-endian fields: [value, number of bytes]. */
  const record = (...fields: [number, 2 | 4][]) => {
    const view = new DataView(new ArrayBuffer(fields.reduce((sum, [, size]) => sum + size, 0)));
    let at = 0;
    for (const [value, size] of fields) {
      if (size === 2) view.setUint16(at, value, true); else view.setUint32(at, value, true);
      at += size;
    }
    return new Uint8Array(view.buffer);
  };
  for (const [name, content] of files) {
    const nameBytes = encoder.encode(name);
    const data = encoder.encode(content);
    // version 2.0, UTF-8 names, stored, a fixed time (1 January 1980) so the same table gives the same file
    const common: [number, 2 | 4][] = [[20, 2], [0x0800, 2], [0, 2], [0, 2], [0x0021, 2], [crc32(data), 4], [data.length, 4], [data.length, 4], [nameBytes.length, 2], [0, 2]];
    const local = record([0x04034b50, 4], ...common);
    directory.push(record([0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]), nameBytes);
    parts.push(local, nameBytes, data);
    offset += local.length + nameBytes.length + data.length;
  }
  const directorySize = directory.reduce((sum, part) => sum + part.length, 0);
  const end = record([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [directorySize, 4], [offset, 4], [0, 2]);
  const all = [...parts, ...directory, end];
  const out = new Uint8Array(all.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of all) { out.set(part, at); at += part.length; }
  return out;
}
