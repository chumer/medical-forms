// How forms behave: scoring rules, conditional questions, completeness against the official sources.
import { describe, expect, it } from 'vitest';
import { computeScores, editionView, formLangs, openFields, progress, questionCount, scoresOf, SCORING, shownAnswers } from '../src/core/model';
import type { FormSpec } from '../src/core/types';
import { valueFor } from '../src/core/values';
import { fillTemplate } from '../src/pdf/fill';
import { formIds, loadForm, loadTemplate } from '../scripts/catalog-fs';
import { editionLeftover, editionSource, leftover } from '../scripts/coverage';
import { ANSWERED, catalog, clone, errorsOf, spec } from './helpers';

describe('scores', () => {
  const all = (form: FormSpec, value: string) => Object.fromEntries(
    [...JSON.stringify(form.items).matchAll(/"id":"(q\d+)"/g)].map(([, id]) => [id, value]));
  it('is switched off: nothing is calculated on screen or written into the PDF', async () => {
    expect(SCORING).toBe(false);
    const form = loadForm('phq-9');
    const answers = all(form, '3');
    expect(computeScores(form, answers)).toEqual({});
    const t = loadTemplate(form, 'de')!;
    expect(t.map.fields['score.total']).toBeDefined();
    const ctx = { form, answers, profile: {}, lang: 'de' as const, answered: ANSWERED };
    expect(valueFor('score.total', ctx)).toBe('');
    const withAnswers = await fillTemplate(t.pdf, t.map, ctx);
    expect(withAnswers.length).toBeGreaterThan(0);
  });
  // The scoring rules themselves stay tested, so they are correct if scoring is switched on again.
  it('sums PHQ-9 and GAD-7 items', () => {
    expect(scoresOf(loadForm('phq-9'), all(loadForm('phq-9'), '3')).total).toBe(27);
    expect(scoresOf(loadForm('gad-7'), all(loadForm('gad-7'), '2')).total).toBe(14);
  });
  it('applies a factor where the instrument defines one', () => {
    const form = structuredClone(loadForm('gad-7'));
    form.scores!.push({ id: 'percent', label: 'x', method: 'sum', factor: 4, items: ['q1', 'q2'] });
    expect(scoresOf(form, { q1: '3', q2: '2' }).percent).toBe(20);
  });
  it('computes nothing while items are open', () => {
    expect(scoresOf(loadForm('gad-7'), { q1: '3' })).toEqual({ total: undefined });
    expect(scoresOf(loadForm('pcfs'), { grade: '3' }).grade).toBe(3);
  });
});

describe('conditional questions', () => {
  const mbsq = loadForm('mbsq');
  it('asks for severity only while the symptom is present', () => {
    const open = (a: Record<string, string>) => openFields(mbsq, a).map((f) => f.path);
    expect(open({})).not.toContain('s1.q1.severity');
    expect(open({ 's1.q1.frequency': '0' })).not.toContain('s1.q1.severity');
    expect(open({ 's1.q1.frequency': '2' })).toContain('s1.q1.severity');
  });

  it('skips follow-up questions the source makes conditional', () => {
    const open = openFields(mbsq, { 's1.q1.frequency': '0', 's2.q6.frequency': '0', 's2.q7.frequency': '0' }).map((f) => f.path);
    expect(open).not.toContain('s1.q3');   // "If fatigue is present …"
    expect(open).not.toContain('s2.q8');   // "If post-exertional symptoms are present …"
    expect(openFields(mbsq, { 's2.q6.frequency': '0', 's2.q7.frequency': '3' }).map((f) => f.path)).toContain('s2.q8');
  });

  it('counts a questionnaire as complete without hidden and optional fields', () => {
    const answers: Record<string, string> = {};
    for (const f of openFields(mbsq, {})) if (f.path.endsWith('.frequency')) answers[f.path] = '0';
    expect(openFields(mbsq, answers)).toEqual([]);
    const p = progress(mbsq, answers);
    expect(p.answered).toBe(p.total);
    expect(p.total).toBe(43);
    // Counted in questions: a symptom that is present needs its severity too, and brings the three
    // follow-up questions on fatigue with it – the total grows by those, not by every field.
    expect(progress(mbsq, { 's1.q1.frequency': '2' })).toEqual({ answered: 0, total: 46 });
    expect(progress(mbsq, { 's1.q1.frequency': '2', 's1.q1.severity': '1' })).toEqual({ answered: 1, total: 46 });
  });

  it('leaves answers of hidden questions out of PDFs and scores', () => {
    const answers = { 's1.q1.frequency': '0', 's1.q1.severity': '3', 's1.q3': 'new-onset' };
    expect(shownAnswers(mbsq, answers)).toEqual({ 's1.q1.frequency': '0' });
  });

  it('rejects conditions on unknown fields, values or later questions', () => {
    const c = clone(catalog);
    const s1 = spec(c, 'mbsq').items[2].items;
    s1[0].items[1].when = { field: 's1.q1.frequency', in: ['9'] };
    s1[1].items[1].when = { field: 's9.q99.frequency', in: ['1'] };
    s1[0].items[0].when = { field: 's1.q2.frequency', in: ['1'] };
    const errors = errorsOf(c);
    expect(errors).toMatch(/s1\.q1\.severity condition names unknown option 's1\.q1\.frequency=9'/);
    expect(errors).toMatch(/s1\.q2\.severity depends on 's9\.q99\.frequency', which is not a choice/);
    expect(errors).toMatch(/s1\.q1\.frequency depends on 's1\.q2\.frequency', which comes later/);
  });

  it('lets a box hide the blank printed before it and the question it skips (IPAQ-SF)', () => {
    const ipaq = loadForm('ipaq-sf');
    expect(progress(ipaq, {}).total).toBe(3);
    // Seven questions: the blanks of one question count once, its box is not a question.
    expect(questionCount(ipaq)).toBe(7);
    // A symptom with frequency and severity is one question.
    expect(questionCount(loadForm('dsq-sf'))).toBe(14);
    expect(progress(loadForm('dsq-sf'), { 'q1.frequency': '2' })).toEqual({ answered: 0, total: 14 });
    expect(progress(loadForm('dsq-sf'), { 'q1.frequency': '2', 'q1.severity': '1' })).toEqual({ answered: 1, total: 14 });
    // A checklist: every box counts, and none has to be ticked.
    const tick = (id: string) => ({ id, type: 'choice' as const, optional: true, label: { en: id }, options: [{ value: 'yes', label: { en: 'Yes' } }] });
    const checklist: FormSpec = { ...ipaq, items: [tick('a'), tick('b'), tick('c')] };
    expect(questionCount(checklist)).toBe(3);
    expect(progress(checklist, {}).total).toBe(0);
    const answers = { 'q1.days': '3', 'q1.none': 'none', 'q2.hours': '1', 'q3.days': '2', 'q4.minutes': '20' };
    // "No vigorous physical activities → Skip to question 3"
    expect(shownAnswers(ipaq, answers)).toEqual({ 'q1.none': 'none', 'q3.days': '2', 'q4.minutes': '20' });
    expect(progress(ipaq, answers)).toEqual({ answered: 1, total: 2 });
    // Only a field of the same group may be named before it appears.
    const c = clone(catalog);
    spec(c, 'ipaq-sf').items.find((item: { id: string }) => item.id === 'q1').items[0].when = { field: 'q3.none', notIn: ['none'] };
    expect(errorsOf(c)).toMatch(/q1\.days depends on 'q3\.none', which comes later/);
  });

  it('scores the PHQ-15 without the optional "women only" item', () => {
    const phq15 = loadForm('phq-15');
    const all = Object.fromEntries('abcdefghijklmno'.split('').map((k) => [k, '2']));
    expect(scoresOf(phq15, all).total).toBe(30);
    const { d: _d, ...withoutD } = all;
    expect(scoresOf(phq15, withoutD).total).toBe(28);
    const { a: _a, ...withoutA } = all;
    expect(scoresOf(phq15, withoutA).total).toBeUndefined();
  });
});

describe('completeness', () => {
  it('finds source text that no form text covers', () => {
    const source = 'TITLE OF THE FORM\nHow are you?\n0 1 2 3\nDo you sleep well?\nOver-\nall fine\nFor office use';
    expect(leftover(source, ['How are you?', 'Overall fine'], ['Title of the form'])).toEqual(['Do you sleep well?', 'For office use']);
  });

  for (const id of formIds()) {
    it(`uses every question of the official ${id} documents`, async () => {
      const form = loadForm(id);
      for (const lang of formLangs(form)) {
        const rest = editionLeftover(form, lang, await editionSource(form, lang));
        // Every source must be checkable (articles need source.section) …
        expect(rest, `${id} [${lang}] has no source.section`).toBeDefined();
        // … and no question may be left over. Other leftovers (page furniture, clinician fields,
        // scoring notes) are reviewed by hand with `npm run coverage`.
        expect(rest!.filter((line) => line.includes('?'))).toEqual([]);
      }
    });
  }

  it('shows a question that only one edition has in that edition only', () => {
    const dsq = loadForm('dsq-pem');
    const paths = (lang: 'de' | 'en') => openFields(editionView(dsq, lang), {}).map((f) => f.path);
    expect(paths('de')).toContain('post-covid');
    expect(paths('en')).not.toContain('post-covid');
    expect(progress(editionView(dsq, 'de'), {}).total).toBe(progress(editionView(dsq, 'en'), {}).total + 1);
  });

  it('rejects scores and languages that do not fit edition-only questions', () => {
    const c = clone(catalog);
    spec(c, 'phq-9').items[2].only = ['de'];
    spec(c, 'phq-15').items[0].only = ['de'];
    const errors = errorsOf(c);
    expect(errors).toMatch(/score 'total' uses 'q1', which does not exist in every edition/);
    expect(errors).toMatch(/phq-15\/form\.json: instructions is limited to 'de', which is not an edition/);
  });
});
