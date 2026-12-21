import { describe, expect, it } from 'vitest';
import { collectionLink, decodeCollection, encodeCollection, makeCollection, MAX_FORMS, MAX_NOTE } from '../src/core/collections';

describe('practice collections', () => {
  const input = { title: 'Vor Ihrem Termin', forms: ['dsq-pem', 'pcfs'], note: 'Bitte im Patientenportal hochladen.', lang: 'de' as const };

  it('round-trips through the link fragment', () => {
    const link = collectionLink('https://medicalforms.org', input);
    expect(link.startsWith('https://medicalforms.org/c#')).toBe(true);
    const c = decodeCollection(new URL(link).hash);
    expect(c).toEqual(makeCollection(input));
    expect(c?.forms).toEqual(['dsq-pem', 'pcfs']);
  });

  it('keeps umlauts, spaces and punctuation in the title', () => {
    const c = decodeCollection(encodeCollection({ ...input, title: 'Fragebögen & Termin: 3. März' }));
    expect(c?.title).toBe('Fragebögen & Termin: 3. März');
  });

  it('gives the same link the same id and different links different ids', () => {
    expect(makeCollection(input).id).toBe(makeCollection({ ...input }).id);
    expect(makeCollection(input).id).not.toBe(makeCollection({ ...input, forms: ['pcfs'] }).id);
    expect(makeCollection(input).id).not.toBe(makeCollection({ ...input, note: 'Bitte zum Termin mitbringen.' }).id);
  });

  it('rejects links without questionnaires', () => {
    expect(decodeCollection('#t=Hallo')).toBeUndefined();
    expect(decodeCollection('')).toBeUndefined();
    expect(decodeCollection('#f=,,')).toBeUndefined();
  });

  it('drops invalid languages, duplicate and malformed ids', () => {
    const c = decodeCollection('#f=pcfs,pcfs,../x,BAD,dsq-pem&lang=fr');
    expect(c?.forms).toEqual(['pcfs', 'dsq-pem']);
    expect(c?.lang).toBeUndefined();
  });

  it('carries no email address; earlier links that had one still open', () => {
    const old = decodeCollection('#t=Termin&f=pcfs&to=praxis@example.org&lang=de');
    expect(old).toEqual(decodeCollection('#t=Termin&f=pcfs&lang=de'));
    expect(JSON.stringify(old)).not.toContain('@');
  });

  it('bounds title, note and number of questionnaires; the note is one line', () => {
    const many = Array.from({ length: 100 }, (_, i) => `f${i}`);
    const c = makeCollection({ title: 'x'.repeat(1000), forms: many, note: 'y'.repeat(1000) });
    expect(c.title.length).toBeLessThanOrEqual(120);
    expect(c.note!.length).toBeLessThanOrEqual(MAX_NOTE);
    expect(c.forms.length).toBe(MAX_FORMS);
    expect(makeCollection({ title: '', forms: ['pcfs'], note: ' Bitte\n hochladen ' }).note).toBe('Bitte hochladen');
  });
});
