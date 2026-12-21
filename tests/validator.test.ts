// The validator: ids, verbatim wording, rights, template maps (what `npm run validate` enforces).
import { describe, expect, it } from 'vitest';
import { formLangs, isPublishable, publishableForm } from '../src/core/model';
import type { FormSpec, Lang, Rights } from '../src/core/types';
import { normalizeWording, validateCatalog, wordingHaystacks } from '../src/core/validate';
import { loadForm } from '../scripts/catalog-fs';
import { catalog, clone, errorsOf, spec } from './helpers';

describe('catalog', () => {
  it('validates without errors or unmapped answers', () => {
    const { errors, warnings } = validateCatalog(catalog);
    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);
  });

  it('rejects an id used by a form and a bundle', () => {
    const c = clone(catalog);
    c.bundles.push({ file: 'pcfs.json', spec: { id: 'pcfs', title: 'x', forms: ['pcfs'] } });
    expect(errorsOf(c)).toMatch(/'pcfs' already used/);
  });

  it('rejects reserved ids and bad slugs', () => {
    const c = clone(catalog);
    c.bundles.push({ file: 'about.json', spec: { id: 'about', title: 'x', forms: ['pcfs'] } });
    c.bundles.push({ file: 'Bad_Id.json', spec: { id: 'Bad_Id', title: 'x', forms: ['pcfs'] } });
    const errors = errorsOf(c);
    expect(errors).toMatch(/'about' is reserved/);
    expect(errors).toMatch(/Bad_Id\.json: \/id must match pattern/);
  });
});

describe('verbatim wording', () => {
  it('rejects text that differs from the official source', () => {
    const c = clone(catalog);
    // the wording of a third-party adaptation instead of the official translation
    spec(c, 'dsq-pem').items[3].label.de = 'Schweres, erschlagenes Gefühl nach Beginn körperlicher Betätigung';
    spec(c, 'dsq-pem').optionSets.severity[2].description.en = 'moderately';
    expect(errorsOf(c)).toMatch(/q1\.label is not verbatim in sources\/de\.kuczyk2025/);
    expect(errorsOf(c)).toMatch(/optionSets\.severity\[2\]\.description is not verbatim/);
  });

  it('checks text that is declared as belonging to another edition (a bilingual table) against the source', () => {
    // The German DSQ-SF is the left column of a table; the English column is declared, not ignored.
    expect(loadForm('dsq-sf').editions.de!.source.otherText).toContain('1. Fatigue/extreme tiredness');
    const c = clone(catalog);
    spec(c, 'dsq-sf').editions.de.source.otherText.push('15. A symptom the article does not list');
    expect(errorsOf(c)).toMatch(/dsq-sf\/form\.json \[de\]: source\.otherText is not in sources\/de\.froehlich/);
  });

  it('rejects own translations and missing edition texts', () => {
    const c = clone(catalog);
    // German texts while there is no official German edition = own translation
    delete spec(c, 'gad-7').editions.de;
    delete spec(c, 'dsq-pem').items[3].label.en;
    const errors = errorsOf(c);
    expect(errors).toMatch(/gad-7\/form\.json: q1\.label has text for 'de' without an official edition/);
    expect(errors).toMatch(/q1\.label lacks the 'en' text/);
  });
});

describe('line-break hyphenation in sources', () => {
  const found = (source: string, text: string) => wordingHaystacks(source).some((h) => h.includes(normalizeWording(text)));
  it('joins words split across lines', () => {
    expect(found('Über-\nhaupt \nnicht', 'Überhaupt nicht')).toBe(true);
    expect(found('An einzel- nen Tagen', 'An einzelnen Tagen')).toBe(true);
    expect(found('Über-\nhaupt nicht', 'Über-haupt nicht')).toBe(true);
  });
  it('keeps real hyphens and does not invent words', () => {
    expect(found('Post-\nCOVID-19', 'Post-COVID-19')).toBe(true);
    expect(found('Post-\nCOVID-19', 'PostCOVID-19')).toBe(false);
    expect(found('ein- oder durchzuschlafen', 'ein- oder durchzuschlafen')).toBe(true);
    expect(found('Überhaupt nicht', 'Überhauptnicht erschwert')).toBe(false);
  });
});

describe('rights', () => {
  it('requires evidence fields per status', () => {
    const c = clone(catalog);
    const en = spec(c, 'dsq-pem').editions.en;
    delete en.rights.licenseUrl;
    spec(c, 'phq-15').editions.en.rights.statement = undefined;
    const errors = errorsOf(c);
    expect(errors).toMatch(/dsq-pem\/form\.json \[en\]: rights 'open-license' requires licenseUrl/);
    expect(errors).toMatch(/phq-15\/form\.json \[en\]: rights 'free-to-use-statement' requires statement/);
  });

  it('publishes the new instruments only in cleared editions', () => {
    for (const id of ['phq-9', 'gad-7', 'pcfs', 'funcap27', 'funcap55', 'mbsq']) expect(formLangs(publishableForm(loadForm(id))!)).toEqual(['de', 'en']);
    expect(formLangs(publishableForm(loadForm('phq-15'))!)).toEqual(['en']);
  });

  it('keeps only cleared editions for publishing', () => {
    const phq9 = loadForm('phq-9');
    const withRights = (rights: Partial<Record<Lang, Rights>>): FormSpec => {
      const form = structuredClone(phq9);
      for (const lang of formLangs(form)) if (rights[lang]) form.editions[lang]!.rights = rights[lang]!;
      return form;
    };
    // Only secondary sources say it is free: not enough.
    const reported: Rights = { status: 'reported-free', holder: 'x' };
    const uncleared = withRights({ de: reported, en: reported });
    expect(formLangs(uncleared).map((l) => isPublishable(uncleared.editions[l]!))).toEqual([false, false]);
    expect(publishableForm(uncleared)).toBeUndefined();
    // An edition without cleared rights is left out together with all of its texts.
    const english = publishableForm(withRights({ de: { status: 'unknown', holder: 'x' } }))!;
    expect(formLangs(english)).toEqual(['en']);
    expect(JSON.stringify(english)).not.toMatch(/Überhaupt nicht|Gesundheitsfragebogen|"de"/);
    // A permission makes an edition publishable; a transcription must still be verified by a person.
    const permitted = withRights({ de: { status: 'permission-granted', holder: 'x', evidence: 'mail' } });
    expect(formLangs(publishableForm(permitted)!)).toEqual(['de', 'en']);
    permitted.editions.de!.source.transcription = 'sources/de.typed.txt';
    expect(formLangs(publishableForm(permitted)!)).toEqual(['en']);
    permitted.editions.de!.source.transcriptionVerifiedBy = 'Test 2026-01-01';
    expect(formLangs(publishableForm(permitted)!)).toEqual(['de', 'en']);
  });
});

describe('template maps', () => {
  it('reports map entries that do not match the form', () => {
    const c = clone(catalog);
    const map = c.forms.find((f) => f.dir === 'dsq-pem')!.editions.de!.map as { fields: Record<string, { options: Record<string, unknown> }> };
    map.fields['q6'].options['maybe'] = map.fields['q6'].options['yes'];
    delete map.fields['q7'].options['no'];
    map.fields['q99'] = { kind: 'text', page: 0, rect: [0, 0, 10, 10] } as never;
    map.fields['meta.stamp'] = { kind: 'text', page: 1, rect: [0, 0, 900, 10] } as never;
    const errors = errorsOf(c);
    expect(errors).toMatch(/'q6' maps unknown option 'maybe'/);
    expect(errors).toMatch(/'q7' option 'no' has no box/);
    expect(errors).toMatch(/unknown answer path 'q99'/);
    expect(errors).toMatch(/meta\.stamp rect outside page 1/);
  });

  it('checks keepPages against the PDF and the targets', () => {
    const c = clone(catalog);
    const map = c.forms.find((f) => f.dir === 'pcfs')!.editions.en!.map as { keepPages: number[] };
    map.keepPages = [2, 9];
    const errors = errorsOf(c);
    expect(errors).toMatch(/keepPages 9 does not exist/);
    expect(errors).toMatch(/grade=0 is on page 3, which keepPages leaves out/);
  });
});

describe('titles', () => {
  it('accepts a title in normal case where the source prints capitals, but no other wording', () => {
    expect(loadForm('phq-9').editions.de!.title).toBe('Gesundheitsfragebogen für Patienten-9 (PHQ-9)');
    const c = clone(catalog);
    spec(c, 'phq-9').editions.de.title = 'Gesundheitsfragebogen für Patientinnen-9 (PHQ-9)';
    spec(c, 'phq-9').items[2].label.de = '1. WENIG INTERESSE ODER FREUDE AN IHREN TÄTIGKEITEN';
    const errors = errorsOf(c);
    expect(errors).toMatch(/phq-9\/form\.json \[de\]: title is not verbatim/);
    expect(errors).toMatch(/q1\.label is not verbatim/);
  });
});
