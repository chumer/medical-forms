// The answers as data inside the PDF, and the table a practice gets from it. Nothing is added up.
import { describe, expect, it } from 'vitest';
import { answerExport, EXPORT_FILE, exportForm, exportTable, parseExport, TABLE_DATES, TABLE_NUMBERS, tabSeparated } from '../src/core/export';
import { editionView } from '../src/core/model';
import { STRINGS } from '../src/i18n';
import { attachAnswers, readAnswers } from '../src/pdf/data';
import { mergePdfs } from '../src/pdf/fill';
import { generateReport } from '../src/pdf/report';
import { loadForm } from '../scripts/catalog-fs';
import { ANSWERED } from './helpers';

const stored = (answers: Record<string, string>) => ({ answers, startedAt: '2026-01-12T10:00:00', updatedAt: '2026-01-14T10:00:00' });
const profile = { firstName: 'Erika', lastName: 'Mustermann', birthdate: '1980-04-12', helped: true, helper: 'Tochter' };

describe('answers as data', () => {
  it('lists every shown question with the printed answer and the value of the chosen option', () => {
    const phq = exportForm(loadForm('phq-9'), 'de', stored({ q1: '2', q9: '0' }));
    expect(phq).toMatchObject({ id: 'phq-9', name: 'PHQ-9', lang: 'de', answered: { from: '2026-01-12', to: '2026-01-14' } });
    expect(phq.answers).toHaveLength(10);
    expect(phq.answers[0]).toEqual({ field: 'q1', question: '1. Wenig Interesse oder Freude an Ihren Tätigkeiten', answer: '2 – An mehr als der Hälfte der Tage', value: '2' });
    // Not answered: listed, empty.
    expect(phq.answers[1]).toMatchObject({ field: 'q2', answer: '', value: '' });
    // A single scale without a question text of its own is named after the questionnaire.
    expect(exportForm(loadForm('pcfs'), 'de', stored({ grade: '3' })).answers).toEqual([expect.objectContaining({ field: 'grade', question: 'Post-COVID-19-Skala des funktionellen Status', value: '3' })]);
    // No sum, no score anywhere.
    expect(JSON.stringify(phq)).not.toMatch(/score|total|sum/i);
  });

  it('names a question after the headings around it and leaves out questions that are not shown', () => {
    const dsq = exportForm(loadForm('dsq-sf'), 'de', stored({ 'q1.frequency': '3' }));
    expect(dsq.answers[0]).toEqual({ field: 'q1.frequency', question: '1. Fatigue/extreme Müdigkeit – Häufigkeit', answer: '3 – meistens', value: '3' });
    // IPAQ: "Keine anstrengende Aktivität" hides the blank before it and question 2.
    const ipaq = exportForm(loadForm('ipaq-sf'), 'de', stored({ 'q1.none': 'none', 'q2.hours': '1', 'q3.days': '2' }));
    const fields = ipaq.answers.map((a) => a.field);
    expect(fields).toContain('q1.none');
    expect(fields).not.toContain('q1.days');
    expect(fields.some((f) => f.startsWith('q2.'))).toBe(false);
    expect(ipaq.answers.find((a) => a.field === 'q3.days')).toMatchObject({ question: expect.stringContaining('Tage pro Woche'), answer: '2', value: '2' });
  });

  it('travels inside the PDF and survives only as long as the file does', async () => {
    const form = loadForm('rand-36');
    const page = () => generateReport({ form: editionView(form, 'en'), answers: { q1: '2' }, profile, lang: 'en', answered: ANSWERED });
    const data = answerExport(profile, [exportForm(form, 'en', stored({ q1: '2' }))], '2026-01-20');
    const pdf = await attachAnswers(await mergePdfs([await page(), await page()]), data);
    expect(await readAnswers(pdf)).toEqual(JSON.parse(JSON.stringify(data)));
    expect(data).toMatchObject({ created: '2026-01-20', person: { lastName: 'Mustermann' }, helped: true, helper: 'Tochter' });
    // A PDF without the file (any other PDF, or pages copied into a new one) has nothing to read.
    expect(await readAnswers(await page())).toBeUndefined();
    expect(await readAnswers(await mergePdfs([pdf]))).toBeUndefined();
    // A file that is no PDF at all, or a damaged one, has no answers either; it is no failure.
    expect(await readAnswers(new TextEncoder().encode('just some text'))).toBeUndefined();
    expect(await readAnswers(pdf.slice(0, 200))).toBeUndefined();
    expect(await readAnswers(new Uint8Array(0))).toBeUndefined();
    expect(EXPORT_FILE).toBe('medicalforms-answers.json');
  });

  it('accepts only its own format', () => {
    const data = answerExport({}, [exportForm(loadForm('phq-9'), 'en', stored({}))]);
    expect(parseExport(JSON.stringify(data))).toEqual(JSON.parse(JSON.stringify(data)));
    expect(parseExport('{"format":"something-else"}')).toBeUndefined();
    expect(parseExport(JSON.stringify({ ...data, forms: [{ id: 'x' }] }))).toBeUndefined();
    expect(parseExport('not json')).toBeUndefined();
  });

  it('becomes a table for spreadsheets, one row per answer', () => {
    const data = answerExport(profile, [exportForm(loadForm('phq-9'), 'de', stored({ q1: '2' }))]);
    const table = exportTable([data], STRINGS.de.readColumns);
    expect(table[0]).toEqual(['Nachname', 'Vorname', 'Geburtsdatum', 'Fragebogen', 'Sprache', 'Ausgefüllt von', 'Ausgefüllt bis', 'Feld', 'Frage', 'Antwort', 'Wert']);
    expect(table[1]).toEqual(['Mustermann', 'Erika', '1980-04-12', 'PHQ-9', 'de', '2026-01-12', '2026-01-14', 'q1', '1. Wenig Interesse oder Freude an Ihren Tätigkeiten', '2 – An mehr als der Hälfte der Tage', '2']);
    expect(table).toHaveLength(11);
    // A box without a printed number ("Keine anstrengende Aktivität") has an answer, but no value to show.
    const ipaq = answerExport(profile, [exportForm(loadForm('ipaq-sf'), 'de', stored({ 'q1.none': 'none' }))]);
    expect(exportTable([ipaq], STRINGS.de.readColumns).find((row) => row[7] === 'q1.none')!.slice(9)).toEqual(['Keine anstrengende Aktivität', '']);
    // The columns a workbook stores as days and as numbers.
    expect(TABLE_DATES.map((c) => table[0][c])).toEqual(['Geburtsdatum', 'Ausgefüllt von', 'Ausgefüllt bis']);
    expect(TABLE_NUMBERS.map((c) => table[0][c])).toEqual(['Wert']);
    // For the clipboard: one line per row, and free text cannot become a formula.
    expect(tabSeparated([['a\tb', 'x\ny', '=1+1', '-3', '-x']])).toBe("a b\tx y\t'=1+1\t-3\t'-x\r\n");
  });
});
