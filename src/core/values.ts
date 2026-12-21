import { answerText, computeScores, editionText, fieldMap, type Field } from './model';
import type { Answers, FormSpec, Lang, Profile } from './types';

const META_LABELS: Record<Lang, { name: string; birthdate: string; date: string; dates: string }> = {
  de: { name: 'Name', birthdate: 'Geburtsdatum', date: 'Ausgefüllt am', dates: 'Ausgefüllt' },
  en: { name: 'Name', birthdate: 'Date of birth', date: 'Completed on', dates: 'Completed' },
};

export function formatDate(iso: string | undefined, lang: Lang): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  return lang === 'de' ? `${m[3]}.${m[2]}.${m[1]}` : `${m[1]}-${m[2]}-${m[3]}`;
}

/** Date for reading on screen, in the app language (never the browser's): "2. März 1975" / "2 March 1975". */
export function formatDateLong(iso: string | undefined, lang: Lang): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  if (!m) return iso ?? '';
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const locale = lang === 'de' ? 'de-DE' : 'en-GB';
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date);
}

/** The calendar day of a moment, in the device's time zone: "2026-01-20". */
export function isoDay(time: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${time.getFullYear()}-${pad(time.getMonth() + 1)}-${pad(time.getDate())}`;
}

export const todayIso = () => isoDay(new Date());

/**
 * The days on which a questionnaire was answered: the first and the latest answer (ISO dates).
 * A PDF can be made much later; what it says about the person holds for these days.
 */
export interface AnswerDays {
  from: string;
  to: string;
}

/** `times`: ISO moments as stored with the answers; older entries only know the latest change. */
export function answerDays(times: { startedAt?: string; updatedAt: string }): AnswerDays {
  const to = isoDay(new Date(times.updatedAt));
  return { from: times.startedAt ? isoDay(new Date(times.startedAt)) : to, to };
}

export interface ValueContext {
  form: FormSpec;
  answers: Answers;
  profile: Profile;
  /** Edition language of the output document. */
  lang: Lang;
  /** Printed as the completion date; a form's own date field gets the day of the latest answer. */
  answered: AnswerDays;
}

export function fullName(profile: Profile): string {
  return [profile.firstName, profile.lastName].map((s) => s?.trim()).filter(Boolean).join(' ');
}

export function stampLines(ctx: ValueContext): string[] {
  const l = META_LABELS[ctx.lang];
  const lines: string[] = [];
  const name = fullName(ctx.profile);
  if (name) lines.push(`${l.name}: ${name}`);
  if (ctx.profile.birthdate) lines.push(`${l.birthdate}: ${formatDate(ctx.profile.birthdate, ctx.lang)}`);
  const { from, to } = ctx.answered;
  lines.push(from === to
    ? `${l.date}: ${formatDate(to, ctx.lang)}`
    : `${l.dates}: ${formatDate(from, ctx.lang)} – ${formatDate(to, ctx.lang)}`);
  return lines;
}

/** The answer as printed in a report: option label with its description, formatted date, number with unit. */
export function printedAnswer(field: Field, raw: string | undefined, lang: Lang): string {
  if (!raw) return '';
  if (field.kind === 'date') return formatDate(raw, lang);
  let answer = answerText(field, raw, lang);
  if (field.kind === 'choice') {
    const option = field.options.find((o) => o.value === raw);
    if (option?.description) answer += ` – ${editionText(option.description, lang)}`;
  }
  if (field.kind === 'number' && field.item.type === 'number' && field.item.unit) answer += ` ${editionText(field.item.unit, lang)}`;
  return answer;
}

/** Text for a map key (answer path, score.<id> or meta.<name>); '' if empty. */
export function valueFor(key: string, ctx: ValueContext): string {
  if (key.startsWith('meta.')) {
    switch (key) {
      case 'meta.name': return fullName(ctx.profile);
      case 'meta.firstName': return ctx.profile.firstName?.trim() ?? '';
      case 'meta.lastName': return ctx.profile.lastName?.trim() ?? '';
      case 'meta.birthdate': return formatDate(ctx.profile.birthdate, ctx.lang);
      case 'meta.date': return formatDate(ctx.answered.to, ctx.lang);
      case 'meta.stamp': return stampLines(ctx).join('\n');
      default: throw new Error(`unknown meta key ${key}`);
    }
  }
  if (key.startsWith('score.')) {
    const v = computeScores(ctx.form, ctx.answers)[key.slice(6)];
    return v === undefined ? '' : String(v);
  }
  const field = fieldMap(ctx.form).get(key);
  if (!field) throw new Error(`${ctx.form.id}: unknown answer path ${key}`);
  const raw = ctx.answers[key];
  if (field.kind === 'date') return formatDate(raw, ctx.lang);
  return answerText(field, raw, ctx.lang);
}
