// App texts, the inputs' own parsing, dates and file names.
import { describe, expect, it } from 'vitest';
import { formatDateLong } from '../src/core/values';
import { STRINGS } from '../src/i18n';
import { pdfFileName } from '../src/output';
import { isoDate, parseNumber } from '../src/ui/inputs';

describe('internationalisation', () => {
  it('has every app text in both languages, with the same shape', () => {
    const shape = (v: unknown): unknown =>
      Array.isArray(v) ? v.map(shape) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v;
    expect(shape(STRINGS.en)).toEqual(shape(STRINGS.de));
    const empty = (v: unknown): boolean => (typeof v === 'string' ? v.trim() === '' : Array.isArray(v) ? v.some(empty) : !!v && typeof v === 'object' && Object.values(v).some(empty));
    expect(empty(STRINGS.de) || empty(STRINGS.en)).toBe(false);
  });

  it('reads dates typed as day, month, year and rejects impossible ones', () => {
    expect(isoDate('2', '3', '1975')).toBe('1975-03-02');
    expect(isoDate('29', '2', '2024')).toBe('2024-02-29');
    expect(isoDate('29', '2', '2023')).toBeUndefined();
    expect(isoDate('31', '4', '1980')).toBeUndefined();
    expect(isoDate('12', '13', '1980')).toBeUndefined();
    expect(isoDate('1', '1', '80')).toBeUndefined();
    expect(isoDate('', '', '')).toBeUndefined();
  });

  it('shows dates in the app language, independent of the browser locale', () => {
    expect(formatDateLong('1975-03-02', 'de')).toBe('2. März 1975');
    expect(formatDateLong('1975-03-02', 'en')).toBe('2 March 1975');
    expect(formatDateLong('', 'en')).toBe('');
  });

  it('reads numbers with a decimal comma or point', () => {
    expect(parseNumber('36,6')).toBe(36.6);
    expect(parseNumber('36.6')).toBe(36.6);
    expect(parseNumber(' 120 ')).toBe(120);
    expect(parseNumber('-3')).toBe(-3);
    expect(parseNumber('1.234,5')).toBeUndefined();
    expect(parseNumber('abc')).toBeUndefined();
  });

  it('keeps letters of any script in PDF file names', () => {
    // Family name first, then the date: a practice's folder sorts by patient and time.
    const name = pdfFileName('PHQ-9', { firstName: 'Łukasz', lastName: 'Şahin-Őri' });
    expect(name).toMatch(/^Şahin-Őri_Łukasz_\d{4}-\d{2}-\d{2}_PHQ-9\.pdf$/);
    expect(pdfFileName('Vor Ihrem Termin', { firstName: 'Иван', lastName: 'Müller' })).toMatch(/^Müller_Иван_\d{4}-\d{2}-\d{2}_Vor-Ihrem-Termin\.pdf$/);
    expect(pdfFileName('PHQ-9', {})).toMatch(/^\d{4}-\d{2}-\d{2}_PHQ-9\.pdf$/);
  });
});
