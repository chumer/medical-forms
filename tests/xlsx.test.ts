// The Excel workbook a practice saves from /read (src/core/xlsx.ts).
import { crc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { xlsxFile } from '../src/core/xlsx';

/** Reads a zip archive the way a spreadsheet program does: from the directory at its end. */
function unzip(bytes: Uint8Array): Map<string, string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const text = (from: number, length: number) => new TextDecoder().decode(bytes.subarray(from, from + length));
  const end = bytes.length - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  const files = new Map<string, string>();
  let at = view.getUint32(end + 16, true);
  for (let i = 0; i < view.getUint16(end + 10, true); i++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    const [method, crc, size, nameLength, local] = [view.getUint16(at + 10, true), view.getUint32(at + 16, true), view.getUint32(at + 24, true), view.getUint16(at + 28, true), view.getUint32(at + 42, true)];
    const name = text(at + 46, nameLength);
    expect(method).toBe(0);
    expect(view.getUint32(local, true)).toBe(0x04034b50);
    expect(text(local + 30, view.getUint16(local + 26, true))).toBe(name);
    const data = bytes.subarray(local + 30 + nameLength, local + 30 + nameLength + size);
    expect(crc32(data)).toBe(crc);
    files.set(name, new TextDecoder().decode(data));
    at += 46 + nameLength;
  }
  expect(at).toBe(end);
  return files;
}

const rows = [
  ['Nachname', 'Geburtsdatum', 'Frage', 'Antwort', 'Wert'],
  ['Müller & Söhne', '1980-04-12', 'Schlafstörungen; Müdigkeit, "Erschöpfung" <stark>', '=1+1', '2'],
  ['Łukasz', 'unbekannt', 'x'.repeat(80), 'Zeile 1\nZeile 2', '1,5'],
  ['', '2026-02-30', '', '', 'ja'],
];
const files = unzip(xlsxFile(rows, { name: 'Antworten', dates: [1], numbers: [4] }));
const sheet = files.get('xl/worksheets/sheet1.xml')!;
const cell = (ref: string) => new RegExp(`<c r="${ref}"[^>]*>[\\s\\S]*?</c>`).exec(sheet)?.[0];

describe('Excel workbook', () => {
  it('is a zip archive with the parts a workbook needs', () => {
    expect([...files.keys()]).toEqual(['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/worksheets/sheet1.xml']);
    for (const [name, xml] of files) {
      expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'), name).toBe(true);
      // every part named in the content types and relationships exists
      for (const [, part] of xml.matchAll(/PartName="\/([^"]+)"/g)) expect(files.has(part), part).toBe(true);
    }
    expect(files.get('xl/workbook.xml')).toContain('<sheet name="Antworten" sheetId="1" r:id="rId1"/>');
  });

  it('keeps every text in its own cell, whatever it contains', () => {
    expect(cell('A2')).toContain('<t xml:space="preserve">Müller &amp; Söhne</t>');
    expect(cell('C2')).toContain('Schlafstörungen; Müdigkeit, &quot;Erschöpfung&quot; &lt;stark&gt;');
    expect(cell('A3')).toContain('Łukasz');
    expect(cell('D3')).toContain('Zeile 1\nZeile 2');
  });

  it('stores a text that looks like a formula as text', () => {
    expect(cell('D2')).toBe('<c r="D2" t="inlineStr" s="0"><is><t xml:space="preserve">=1+1</t></is></c>');
    expect(sheet).not.toContain('<f>');
  });

  it('stores days as dates and numbers as numbers, and leaves the rest as text', () => {
    expect(cell('B2')).toBe('<c r="B2" s="3"><v>29323</v></c>'); // 12 April 1980
    expect(cell('E2')).toBe('<c r="E2" s="0"><v>2</v></c>');
    expect(cell('E3')).toBe('<c r="E3" s="0"><v>1.5</v></c>');
    expect(cell('B3')).toContain('unbekannt');
    expect(cell('B4')).toContain('<t xml:space="preserve">2026-02-30</t>'); // no such day
    expect(cell('E4')).toContain('ja');
    expect(cell('B1')).toContain('Geburtsdatum'); // a heading is never a date
  });

  it('shows bold headings that stay in view, with a filter', () => {
    expect(cell('A1')).toContain('s="1"');
    expect(sheet).toContain('state="frozen"');
    expect(sheet).toContain('<autoFilter ref="A1:E4"/>');
  });

  it('wraps long texts instead of widening the column without end', () => {
    expect(cell('C3')).toContain('s="2"');
    expect(sheet).toContain('<col min="3" max="3" width="60" customWidth="1"/>');
  });

  it('is the same file for the same table', () => {
    expect(xlsxFile(rows, { name: 'Antworten' })).toEqual(xlsxFile(rows, { name: 'Antworten' }));
  });

  it('gives the sheet a name Excel accepts', () => {
    const named = unzip(xlsxFile(rows, { name: 'Antworten: PHQ-9 / GAD-7 [Praxis Dr. Mustermann & Partner]' })).get('xl/workbook.xml')!;
    expect(/<sheet name="([^"]*)"/.exec(named)![1]).toBe('Antworten  PHQ-9   GAD-7  Praxi'); // 31 characters
  });
});
