import { describe, expect, it } from 'vitest';
import { collectionLink, decodeCollection, encodeCollection, makeCollection, MAX_FORMS } from '../src/core/collections';

describe('practice collections', () => {
  const input = { title: 'Vor Ihrem Termin', forms: ['dsq-pem', 'pcfs'], recipient: 'praxis@example.org', lang: 'de' as const };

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
    expect(makeCollection(input).id).not.toBe(makeCollection({ ...input, recipient: 'other@example.org' }).id);
  });

  it('rejects links without questionnaires', () => {
    expect(decodeCollection('#t=Hallo')).toBeUndefined();
    expect(decodeCollection('')).toBeUndefined();
    expect(decodeCollection('#f=,,')).toBeUndefined();
  });

  it('drops invalid emails, languages, duplicate and malformed ids', () => {
    const c = decodeCollection('#f=pcfs,pcfs,../x,BAD,dsq-pem&to=not-an-email&lang=fr');
    expect(c?.forms).toEqual(['pcfs', 'dsq-pem']);
    expect(c?.recipient).toBeUndefined();
    expect(c?.lang).toBeUndefined();
  });

  it('rejects address lists that would add hidden recipients', () => {
    expect(decodeCollection('#f=pcfs&to=a@example.org,b@evil.example')?.recipient).toBeUndefined();
  });

  it('bounds title length and number of questionnaires', () => {
    const many = Array.from({ length: 100 }, (_, i) => `f${i}`);
    const c = makeCollection({ title: 'x'.repeat(1000), forms: many });
    expect(c.title.length).toBeLessThanOrEqual(120);
    expect(c.forms.length).toBe(MAX_FORMS);
  });
});
