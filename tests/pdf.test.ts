// PDF output: filled templates and reports of every edition, fonts, the cover page.
import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { editionView, formLangs, shownAnswers } from '../src/core/model';
import { coverPage } from '../src/pdf/cover';
import { fillTemplate } from '../src/pdf/fill';
import { generateReport } from '../src/pdf/report';
import { formIds, loadForm, loadTemplate } from '../scripts/catalog-fs';
import { fonts } from '../scripts/fonts-fs';
import { sampleAnswers } from '../scripts/sample-answers';
import { ANSWERED } from './helpers';

describe('pdf output', () => {
  for (const id of formIds()) {
    it(`fills templates and reports for every edition of ${id}`, async () => {
      const form = loadForm(id);
      const answers = shownAnswers(form, sampleAnswers(form));
      const profile = { firstName: 'Zoë', lastName: 'Ünal – Test ☺', birthdate: '1980-04-12' };
      for (const lang of formLangs(form)) {
        const ctx = { form: editionView(form, lang), answers, profile, lang, answered: ANSWERED };
        const t = loadTemplate(form, lang);
        if (t) {
          const out = await fillTemplate(t.pdf, t.map, ctx, { footer: [form.editions[lang]!.attribution], fonts });
          expect((await PDFDocument.load(out)).getPageCount()).toBe(t.map.keepPages?.length ?? t.map.pages);
        }
        const report = await generateReport(ctx, ['footer']);
        expect((await PDFDocument.load(report)).getPageCount()).toBeGreaterThan(0);
      }
    });
  }
});

describe('characters beyond Western European', () => {
  it('writes names and answers beyond Western European letters into the PDF', async () => {
    const form = loadForm('mbsq');
    const t = loadTemplate(form, 'de')!;
    const ctx = {
      form, lang: 'de' as const, answered: ANSWERED,
      profile: { firstName: 'Łukasz Иван', lastName: 'Şahin-Őri' },
      answers: { 's1.q1.frequency': '0', 'main.symptoms.t1': 'Ból głowy · Ελένη' },
    };
    const missing = new Set<string>();
    const withFont = await fillTemplate(t.pdf, t.map, ctx, { fonts, missing });
    expect([...missing]).toEqual([]);
    // Without the Unicode font the same text loses letters, and says which.
    const lost = new Set<string>();
    await fillTemplate(t.pdf, t.map, ctx, { missing: lost });
    expect([...lost].sort()).toEqual([...new Set('ŁИванŞŐłΕλένη')].sort());
    expect(withFont.length).toBeGreaterThan(0);
    // Plain Western European text needs no font download.
    let loaded = 0;
    const counting = { regular: async () => { loaded++; return fonts.regular(); }, bold: async () => { loaded++; return fonts.bold(); } };
    await fillTemplate(t.pdf, t.map, { ...ctx, profile: { firstName: 'Zoë', lastName: 'Müller-Åström' }, answers: {} }, { fonts: counting });
    expect(loaded).toBe(0);
  });

  it('reports characters no embedded font can write (CJK, right-to-left)', async () => {
    const form = loadForm('phq-9');
    const t = loadTemplate(form, 'en')!;
    const missing = new Set<string>();
    await fillTemplate(t.pdf, t.map, { form, lang: 'en', answered: ANSWERED, profile: { firstName: '李', lastName: 'محمد' }, answers: {} }, { fonts, missing });
    expect(missing.has('李')).toBe(true);
    expect(missing.has('م')).toBe(true);
  });
});

describe('cover page of a combined PDF', () => {
  it('lists the questionnaires with their completeness on one page', async () => {
    const missing = new Set<string>();
    const bytes = await coverPage({
      title: 'Vor Ihrem Termin', lines: ['Name: Łukasz Şahin', 'Geburtsdatum: 12.04.1980', 'Ausgefüllt am: 20.01.2026'],
      heading: 'Enthaltene Fragebögen',
      rows: [
        { name: 'PHQ-9', title: 'Gesundheitsfragebogen für Patienten-9 (PHQ-9)', state: '9 von 10 beantwortet' },
        { name: 'MBSQ', title: 'Munich Berlin Symptom Questionnaire (MBSQ) – Ärztlicher Anamnesebogen für Erwachsene bei Verdacht auf ME/CFS', state: 'nicht ausgefüllt' },
      ],
      footer: ['Dieses Deckblatt listet die Fragebögen auf. Es enthält keine Auswertung.'],
    }, fonts, missing);
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
    expect([...missing]).toEqual([]);
  });
});
