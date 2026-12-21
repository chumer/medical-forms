import type {
  Answers, ChoiceItem, Condition, Edition, FormSpec, I18n, Item, Lang, Option, Score, TableItem, When,
} from './types';
import { isLang, LANGS, PUBLISHABLE } from './types';

/**
 * Resolve a text. App texts (bundles) may fall back to another language;
 * form texts are always requested in an edition language, so no fallback happens there.
 */
export function tr(text: I18n | undefined, lang: Lang): string {
  if (text === undefined) return '';
  if (typeof text === 'string') return text;
  return text[lang] ?? Object.values(text).find((v) => v !== undefined) ?? '';
}

/** Form text in exactly the edition language: never falls back to another language. */
export function editionText(value: I18n | undefined, lang: Lang): string {
  if (value === undefined) return '';
  return typeof value === 'string' ? value : value[lang] ?? '';
}

/** Languages with an official edition, in LANGS order. */
export function formLangs(form: FormSpec): Lang[] {
  return LANGS.filter((l) => form.editions[l]);
}

/** The edition to show for a UI language: the same language if official, else the first available. */
export function editionFor(form: FormSpec, uiLang: Lang): { lang: Lang; edition: Edition; exact: boolean } {
  const exact = !!form.editions[uiLang];
  const lang = exact ? uiLang : formLangs(form)[0];
  return { lang, edition: form.editions[lang]!, exact };
}

const views = new WeakMap<FormSpec, Partial<Record<Lang, FormSpec>>>();

/**
 * The form as one edition has it: without the items that exist only in other editions.
 * Everything that shows, counts or prints questions works on this view.
 */
export function editionView(form: FormSpec, lang: Lang): FormSpec {
  const cached = views.get(form)?.[lang];
  if (cached) return cached;
  const keep = (items: Item[]): Item[] => items
    .filter((it) => !it.only || it.only.includes(lang))
    .map((it) => (it.type === 'group' ? { ...it, items: keep(it.items) } : it));
  const all = (items: Item[]): boolean => items.every((it) => !it.only && (it.type !== 'group' || all(it.items)));
  const view = all(form.items) ? form : { ...form, items: keep(form.items) };
  views.set(form, { ...views.get(form), [lang]: view });
  return view;
}

export function isPublishable(edition: Edition): boolean {
  const verified = !edition.source.transcription || !!edition.source.transcriptionVerifiedBy;
  return PUBLISHABLE.includes(edition.rights.status) && verified;
}

/**
 * Copy of the form restricted to publishable editions (undefined if none is left).
 * Texts of the dropped languages are removed too, so they are not shipped at all.
 */
export function publishableForm(form: FormSpec): FormSpec | undefined {
  const keep = LANGS.filter((l) => form.editions[l] && isPublishable(form.editions[l]!));
  if (keep.length === 0) return undefined;
  const editions = Object.fromEntries(keep.map((l) => [l, form.editions[l]]));
  const strip = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(strip);
    if (v === null || typeof v !== 'object') return v;
    const entries = Object.entries(v);
    const isI18n = entries.length > 0 && entries.every(([k, x]) => isLang(k) && typeof x === 'string');
    if (isI18n) return Object.fromEntries(entries.filter(([k]) => isLang(k) && keep.includes(k)));
    return Object.fromEntries(entries.map(([k, x]) => [k, strip(x)]));
  };
  return {
    ...form,
    editions,
    items: strip(form.items) as Item[],
    optionSets: strip(form.optionSets) as FormSpec['optionSets'],
    scores: strip(form.scores) as FormSpec['scores'],
  };
}

export function resolveOptions(form: FormSpec, item: ChoiceItem): Option[] {
  if (typeof item.options !== 'string') return item.options;
  const set = form.optionSets?.[item.options];
  if (!set) throw new Error(`${form.id}: unknown option set '${item.options}' in item '${item.id}'`);
  return set;
}

export function optionScore(option: Option): number {
  return option.score ?? Number(option.value);
}

/** One answerable field of a form. */
interface FieldBase {
  path: string;
  /** Conditions of the item and of its enclosing groups; all must hold for the field to be shown. */
  when: When[];
  optional: boolean;
}
export type Field = FieldBase & (
  | { kind: 'choice'; item: ChoiceItem; options: Option[] }
  | { kind: 'text' | 'number' | 'date'; item: Item }
  | { kind: 'cell'; table: TableItem; rowId: string; columnId: string; input: 'text' | 'number' });

function holds(c: Condition, answers: Answers): boolean {
  const v = answers[c.field] ?? '';
  if (c.in && !c.in.includes(v)) return false;
  if (c.notIn && c.notIn.includes(v)) return false;
  return true;
}

export function whenHolds(when: When | undefined, answers: Answers): boolean {
  if (!when) return true;
  return 'any' in when ? when.any.some((c) => holds(c, answers)) : holds(when, answers);
}

export const isShown = (field: Field, answers: Answers) => field.when.every((w) => whenHolds(w, answers));

/** Answers without those of fields that are currently not shown; what PDFs and scores use. */
export function shownAnswers(form: FormSpec, answers: Answers): Answers {
  const out: Answers = { ...answers };
  for (const f of fields(form)) if (!isShown(f, answers)) delete out[f.path];
  return out;
}

/** Fields that are shown, required and still empty, in document order. */
export function openFields(form: FormSpec, answers: Answers): Field[] {
  return fields(form).filter((f) => f.kind !== 'cell' && !f.optional && isShown(f, answers) && !(answers[f.path] ?? '').trim());
}

/** All answer paths of a form in document order. */
export function fields(form: FormSpec): Field[] {
  const out: Field[] = [];
  const walk = (items: Item[], prefix: string, inherited: When[]) => {
    for (const item of items) {
      const path = prefix + item.id;
      const when = item.when ? [...inherited, item.when] : inherited;
      const optional = !!item.optional;
      switch (item.type) {
        case 'info':
          break;
        case 'choice':
          out.push({ path, when, optional, kind: 'choice', item, options: resolveOptions(form, item) });
          break;
        case 'text':
        case 'number':
        case 'date':
          out.push({ path, when, optional, kind: item.type, item });
          break;
        case 'table':
          for (const row of item.rows) {
            if (!('id' in row)) continue;
            for (const col of item.columns) {
              out.push({
                path: `${path}.${row.id}.${col.id}`, when, optional, kind: 'cell', table: item,
                rowId: row.id, columnId: col.id, input: col.input,
              });
            }
          }
          break;
        case 'group':
          walk(item.items, path + '.', when);
          break;
      }
    }
  };
  walk(form.items, '', []);
  return out;
}

export function fieldMap(form: FormSpec): Map<string, Field> {
  return new Map(fields(form).map((f) => [f.path, f]));
}

export function computeScore(form: FormSpec, score: Score, answers: Answers): number | undefined {
  const byPath = fieldMap(form);
  const values: number[] = [];
  let missing = 0;
  for (const path of score.items) {
    const field = byPath.get(path);
    if (!field || field.kind !== 'choice') throw new Error(`${form.id}: score '${score.id}' references non-choice '${path}'`);
    const answer = answers[path];
    const option = field.options.find((o) => o.value === answer);
    if (option) values.push(optionScore(option));
    else if (!field.optional) missing++;
  }
  const requireAll = score.requireAll ?? true;
  // Optional items (e.g. "women only") may stay empty; all others must be answered.
  if (values.length === 0 || (requireAll && missing > 0)) return undefined;
  const result = score.method === 'value' ? values[0] : values.reduce((a, b) => a + b, 0);
  return result * (score.factor ?? 1);
}

/**
 * Scores are NOT calculated. Software that computes values used for the diagnosis or monitoring
 * of an individual patient may count as a medical device (EU MDR); filling in a form and passing
 * it on does not. The forms keep their `scores` definitions (the instruments' own scoring rules),
 * so this can be switched on again once the question is legally settled.
 */
export const SCORING: boolean = false;

/** Scores shown in the app and written into PDFs: none while SCORING is off. */
export function computeScores(form: FormSpec, answers: Answers): Record<string, number | undefined> {
  return SCORING ? scoresOf(form, answers) : {};
}

/** The instrument's scoring rules applied to the answers (independent of the SCORING switch). */
export function scoresOf(form: FormSpec, answers: Answers): Record<string, number | undefined> {
  const out: Record<string, number | undefined> = {};
  const shown = shownAnswers(form, answers);
  for (const s of form.scores ?? []) out[s.id] = computeScore(form, s, shown);
  return out;
}

/** Longest label of one part of a question ("Frequency", "hours per day", "1"). */
const PART_LABEL = 24;

/**
 * A question as a person counts it. Mostly that is one field. A question answered in several
 * parts is still one: frequency and severity of a symptom, "___ hours ___ minutes" with the box
 * "Don't know" beside them, three numbered lines of free text. In the form such a question is a
 * group whose members are all fields with short labels (but not a list of boxes to tick: there
 * every box counts). A table counts row by row.
 */
export interface Question {
  path: string;
  fields: Field[];
  /** A table row is answered as soon as one of its cells is filled in. */
  anyPart?: boolean;
}

export function questions(form: FormSpec): Question[] {
  const byPath = fieldMap(form);
  const out: Question[] = [];
  const isPart = (item: Item) =>
    ['choice', 'text', 'number', 'date'].includes(item.type) && Object.values(item.label ?? {}).every((label) => label.length <= PART_LABEL);
  // A list of boxes to tick is a checklist: every box is a question of its own.
  const isBox = (item: Item) => item.type === 'choice' && resolveOptions(form, item).length === 1;
  const walk = (items: Item[], prefix: string) => {
    for (const item of items) {
      const path = prefix + item.id;
      if (item.type === 'group') {
        if (item.items.every(isPart) && !item.items.every(isBox)) out.push({ path, fields: item.items.map((part) => byPath.get(`${path}.${part.id}`)!) });
        else walk(item.items, `${path}.`);
      } else if (item.type === 'table') {
        for (const row of item.rows) {
          if ('id' in row) out.push({ path: `${path}.${row.id}`, anyPart: true, fields: item.columns.map((c) => byPath.get(`${path}.${row.id}.${c.id}`)!) });
        }
      } else if (item.type !== 'info') out.push({ path, fields: [byPath.get(path)!] });
    }
  };
  walk(form.items, '');
  return out;
}

/**
 * Number of questions asked at the start (follow-up questions appear only when they apply).
 * Free-text lines and table cells are not counted.
 */
export function questionCount(form: FormSpec): number {
  return questions(form).filter((q) => q.fields.some((f) => f.kind !== 'cell' && f.kind !== 'text' && isShown(f, {}))).length;
}

/**
 * How many of the questions that have to be answered are answered. Counted in questions, not in
 * fields: a symptom with frequency and severity is one question, done when both are given.
 * Questions that do not apply and questions nobody has to answer are left out.
 */
export function progress(form: FormSpec, answers: Answers): { answered: number; total: number } {
  let answered = 0;
  let total = 0;
  const filled = (f: Field) => (answers[f.path] ?? '').trim() !== '';
  for (const question of questions(form)) {
    const required = question.fields.filter((f) => !f.optional && isShown(f, answers));
    if (required.length === 0) continue;
    total++;
    if (question.anyPart ? required.some(filled) : required.every(filled)) answered++;
  }
  return { answered, total };
}

/** Display text of an answer (option label for choices). */
export function answerText(field: Field, value: string | undefined, lang: Lang): string {
  if (value === undefined || value === '') return '';
  if (field.kind === 'choice') {
    const option = field.options.find((o) => o.value === value);
    return option ? editionText(option.label, lang) : value;
  }
  return value;
}
