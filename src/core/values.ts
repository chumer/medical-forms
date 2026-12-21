import { answerText, computeScores, fieldMap } from './model';
import type { Answers, FormSpec, Lang, Profile } from './types';

const META_LABELS: Record<Lang, { name: string; birthdate: string; date: string }> = {
  de: { name: 'Name', birthdate: 'Geburtsdatum', date: 'Ausgefüllt am' },
  en: { name: 'Name', birthdate: 'Date of birth', date: 'Completed on' },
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

export function todayIso(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export interface ValueContext {
  form: FormSpec;
  answers: Answers;
  profile: Profile;
  /** Edition language of the output document. */
  lang: Lang;
  /** ISO date printed as completion date. */
  date: string;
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
  lines.push(`${l.date}: ${formatDate(ctx.date, ctx.lang)}`);
  return lines;
}

/** Text for a map key (answer path, score.<id> or meta.<name>); '' if empty. */
export function valueFor(key: string, ctx: ValueContext): string {
  if (key.startsWith('meta.')) {
    switch (key) {
      case 'meta.name': return fullName(ctx.profile);
      case 'meta.firstName': return ctx.profile.firstName?.trim() ?? '';
      case 'meta.lastName': return ctx.profile.lastName?.trim() ?? '';
      case 'meta.birthdate': return formatDate(ctx.profile.birthdate, ctx.lang);
      case 'meta.date': return formatDate(ctx.date, ctx.lang);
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
