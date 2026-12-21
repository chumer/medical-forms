// The answers of a PDF as data, for a practice's own table or software: the questions as
// printed, the answers as printed and the value of each chosen option. The PDF carries this as
// an embedded file (pdf/data.ts); the page /read shows it again. Nothing is added up or judged.
import { editionText, editionView, fieldMap, isShown } from './model';
import type { Answers, FormSpec, I18n, Item, Lang, Profile } from './types';
import { answerDays, printedAnswer, todayIso, type AnswerDays } from './values';

export const EXPORT_FORMAT = 'medicalforms-answers';
/** Name of the file embedded into the PDF. */
export const EXPORT_FILE = 'medicalforms-answers.json';

export interface ExportedAnswer {
  /** Answer path in the form, e.g. "q1" or "q3.frequency". Stable across languages. */
  field: string;
  /** The question as printed, after the headings of the groups it stands in. */
  question: string;
  /** The answer as printed: option text, number with unit, date, free text. '' if not answered. */
  answer: string;
  /**
   * What was stored: the value of the chosen option (the number printed on the form, or a short
   * code where the form prints none), a number, an ISO date. '' for free text and if not answered.
   */
  value: string;
}

export interface ExportedForm {
  id: string;
  /** Short name, e.g. "PHQ-9". */
  name: string;
  version: number;
  /** Language of the edition that was filled in. */
  lang: Lang;
  title: string;
  answered: AnswerDays;
  answers: ExportedAnswer[];
}

export interface AnswerExport {
  format: typeof EXPORT_FORMAT;
  version: 1;
  /** ISO day the PDF was created. */
  created: string;
  person: Pick<Profile, 'firstName' | 'lastName' | 'birthdate'>;
  helped?: boolean;
  helper?: string;
  forms: ExportedForm[];
}

/**
 * One questionnaire as data, in the edition `lang`. Questions that are not shown (unmet
 * condition) are left out; shown questions without an answer are listed with an empty answer.
 */
export function exportForm(
  form: FormSpec, lang: Lang, stored: { answers: Answers; startedAt?: string; updatedAt: string },
): ExportedForm {
  const view = editionView(form, lang);
  const byPath = fieldMap(view);
  const text = (t: I18n | undefined) => (t ? editionText(t, lang) : '');
  const answers: ExportedAnswer[] = [];
  const add = (path: string, headings: string[]) => {
    const field = byPath.get(path)!;
    if (!isShown(field, stored.answers)) return;
    const raw = (stored.answers[path] ?? '').trim();
    answers.push({
      field: path,
      // A questionnaire that is a single scale has no question text of its own: its title asks.
      question: headings.filter(Boolean).join(' – ') || form.editions[lang]!.title,
      answer: printedAnswer(field, raw, lang),
      value: field.kind === 'text' || (field.kind === 'cell' && field.input === 'text') ? '' : raw,
    });
  };
  const walk = (items: Item[], prefix: string, headings: string[]) => {
    for (const item of items) {
      const path = prefix + item.id;
      const here = [...headings, text(item.label)];
      if (item.type === 'group') walk(item.items, `${path}.`, here);
      else if (item.type === 'table') {
        for (const row of item.rows) {
          if (!('id' in row)) continue;
          for (const column of item.columns) add(`${path}.${row.id}.${column.id}`, [...here, text(row.label), text(column.label)]);
        }
      } else if (item.type !== 'info') add(path, here);
    }
  };
  walk(view.items, '', []);
  return {
    id: form.id, name: form.instrument.name, version: form.version, lang,
    title: form.editions[lang]!.title, answered: answerDays(stored), answers,
  };
}

/** Everything one PDF holds. */
export function answerExport(profile: Profile, forms: ExportedForm[], created = todayIso()): AnswerExport {
  const clean = (s: string | undefined) => s?.trim() || undefined;
  return {
    format: EXPORT_FORMAT, version: 1, created,
    person: { firstName: clean(profile.firstName), lastName: clean(profile.lastName), birthdate: profile.birthdate },
    ...(profile.helped ? { helped: true, helper: clean(profile.helper) } : {}),
    forms,
  };
}

/** Reads the embedded file again; undefined if it is not what this app writes. */
export function parseExport(json: string): AnswerExport | undefined {
  try {
    const data = JSON.parse(json) as Partial<AnswerExport>;
    const isText = (v: unknown) => typeof v === 'string';
    const ok = data.format === EXPORT_FORMAT && data.version === 1 && isText(data.created) &&
      !!data.person && typeof data.person === 'object' && Object.values(data.person).every(isText) && Array.isArray(data.forms) &&
      data.forms.every((f) => !!f && isText(f.id) && isText(f.name) && isText(f.title) && isText(f.lang) &&
        !!f.answered && isText(f.answered.from) && isText(f.answered.to) && Array.isArray(f.answers) &&
        f.answers.every((a) => !!a && isText(a.field) && isText(a.question) && isText(a.answer) && isText(a.value)));
    return ok ? (data as AnswerExport) : undefined;
  } catch {
    return undefined;
  }
}

/** Column headings of the table, in the app language. */
export interface TableLabels {
  lastName: string; firstName: string; birthdate: string; form: string; lang: string;
  from: string; to: string; field: string; question: string; answer: string; value: string;
}

/**
 * The value as a practice reads it: the number printed next to the chosen answer. Options the
 * form prints without a number are stored under a short code ("yes", "11-13"); that is for
 * software, in a table it would only puzzle.
 */
export const printedValue = (answer: ExportedAnswer) => (/^-?\d+([.,]\d+)?$/.test(answer.value) ? answer.value : '');

/** Columns of exportTable that hold days and numbers; a spreadsheet file stores them as such. */
export const TABLE_DATES = [2, 5, 6];
export const TABLE_NUMBERS = [10];

/** One row per answer, with the person and the questionnaire repeated in every row (first row: headings). */
export function exportTable(exports: AnswerExport[], labels: TableLabels): string[][] {
  const head = [labels.lastName, labels.firstName, labels.birthdate, labels.form, labels.lang, labels.from, labels.to,
    labels.field, labels.question, labels.answer, labels.value];
  const rows = exports.flatMap((e) => e.forms.flatMap((f) => f.answers.map((a) => [
    e.person.lastName ?? '', e.person.firstName ?? '', e.person.birthdate ?? '', f.name, f.lang, f.answered.from, f.answered.to,
    a.field, a.question, a.answer, printedValue(a),
  ])));
  return [head, ...rows];
}

/**
 * The table as text for the clipboard: pasted into a spreadsheet, tabs become columns. A cell
 * that a spreadsheet would run as a formula (free text starting with "=", "+", "-" or "@")
 * gets a leading apostrophe.
 */
export function tabSeparated(table: string[][]): string {
  const cell = (raw: string) => (/^[=+\-@]/.test(raw) && !/^-?\d+([.,]\d+)?$/.test(raw) ? `'${raw}` : raw).replace(/\s+/g, ' ').trim();
  return table.map((row) => row.map(cell).join('\t')).join('\r\n') + '\r\n';
}
