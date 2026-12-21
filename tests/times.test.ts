// When a questionnaire was answered and when its PDF was made: two dates that are kept apart.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { answerDays, stampLines, valueFor } from '../src/core/values';
import { pdfFooter } from '../src/pdf/notes';
import { loadAnswers, markPdfCreated, saveAnswers } from '../src/storage';
import { loadForm } from '../scripts/catalog-fs';

const form = loadForm('phq-9');
const ctx = (from: string, to: string) => ({ form, answers: {}, profile: {}, lang: 'de' as const, answered: { from, to } });

describe('the days a questionnaire was answered', () => {
  it('prints one day, or the first and the latest day', () => {
    expect(stampLines(ctx('2026-01-14', '2026-01-14'))).toEqual(['Ausgefüllt am: 14.01.2026']);
    expect(stampLines(ctx('2026-01-12', '2026-01-14'))).toEqual(['Ausgefüllt: 12.01.2026 – 14.01.2026']);
    expect(stampLines({ ...ctx('2026-01-12', '2026-01-14'), lang: 'en' })).toEqual(['Completed: 2026-01-12 – 2026-01-14']);
  });

  it("writes the day of the latest answer into a form's own date field", () => {
    expect(valueFor('meta.date', ctx('2026-01-12', '2026-01-14'))).toBe('14.01.2026');
  });

  it('reads the days from the stored times; older entries only know the latest change', () => {
    const noon = (day: string) => new Date(`${day}T12:00:00`).toISOString();
    expect(answerDays({ startedAt: noon('2026-01-12'), updatedAt: noon('2026-01-14') })).toEqual({ from: '2026-01-12', to: '2026-01-14' });
    expect(answerDays({ updatedAt: noon('2026-01-14') })).toEqual({ from: '2026-01-14', to: '2026-01-14' });
  });

  it('names both dates in the footer of the PDF, and help if there was any', () => {
    const days = { from: '2026-01-12', to: '2026-01-14' };
    expect(pdfFooter('de', { from: '2026-01-14', to: '2026-01-14' }, {}, '2026-01-20'))
      .toBe('Digital ausgefüllt mit medicalforms.org am 14.01.2026 · PDF erstellt am 20.01.2026');
    expect(pdfFooter('de', days, { helped: true, helper: ' Tochter ' }, '2026-01-20'))
      .toBe('Digital ausgefüllt mit medicalforms.org vom 12.01.2026 bis 14.01.2026 · PDF erstellt am 20.01.2026 · Mit Unterstützung ausgefüllt (Tochter)');
    expect(pdfFooter('en', days, { helped: true }, '2026-01-20'))
      .toBe('Completed digitally with medicalforms.org from 2026-01-12 to 2026-01-14 · PDF created on 2026-01-20 · Filled in with assistance');
    // A name without the tick is not printed.
    expect(pdfFooter('en', days, { helper: 'daughter' }, '2026-01-20')).not.toContain('daughter');
  });
});

describe('stored times', () => {
  const spec = form;
  beforeEach(() => {
    const items = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value),
      removeItem: (key: string) => void items.delete(key),
    });
    vi.useFakeTimers();
  });

  it('keeps the time of the first answer and moves the time of the latest', () => {
    vi.setSystemTime(new Date('2026-01-12T10:00:00Z'));
    saveAnswers(spec, { q1: '1' });
    vi.setSystemTime(new Date('2026-01-14T10:00:00Z'));
    saveAnswers(spec, { q1: '1', q2: '0' });
    expect(loadAnswers(spec)).toMatchObject({ startedAt: '2026-01-12T10:00:00.000Z', updatedAt: '2026-01-14T10:00:00.000Z' });
  });

  it('remembers when a PDF was created, also after a later change; starting again forgets everything', () => {
    vi.setSystemTime(new Date('2026-01-12T10:00:00Z'));
    saveAnswers(spec, { q1: '1' });
    vi.setSystemTime(new Date('2026-01-13T10:00:00Z'));
    markPdfCreated(spec);
    vi.setSystemTime(new Date('2026-01-14T10:00:00Z'));
    saveAnswers(spec, { q1: '2' });
    expect(loadAnswers(spec)).toMatchObject({ pdfAt: '2026-01-13T10:00:00.000Z', updatedAt: '2026-01-14T10:00:00.000Z' });
    saveAnswers(spec, { q1: '' });
    expect(loadAnswers(spec)).toBeUndefined();
    vi.setSystemTime(new Date('2026-02-14T10:00:00Z'));
    expect(saveAnswers(spec, { q1: '1' })).toEqual({ answers: { q1: '1' }, startedAt: '2026-02-14T10:00:00.000Z', updatedAt: '2026-02-14T10:00:00.000Z' });
  });
});
