// What the app prints on a PDF besides the answers: when the questionnaire was answered, when
// the PDF was made and whether someone helped. In the app language, like every text of the app.
import type { Lang, Profile } from '../core/types';
import { formatDate, todayIso, type AnswerDays } from '../core/values';
import { STRINGS, type Strings } from '../i18n';

/** "am 14.01.2026" or, if the answers were given over several days, "vom 12.01.2026 bis 14.01.2026". */
export function answeredWhen(lang: Lang, answered: AnswerDays): string {
  const S = STRINGS[lang];
  const day = (iso: string) => formatDate(iso, lang);
  return answered.from === answered.to ? S.onDay(day(answered.to)) : S.fromDayToDay(day(answered.from), day(answered.to));
}

/** "Mit Unterstützung ausgefüllt (Tochter)"; '' if the person fills in alone. */
export function helpNote(S: Strings, profile: Profile): string {
  if (!profile.helped) return '';
  const who = profile.helper?.trim();
  return who ? S.helpedBy(who) : S.helped;
}

/**
 * The line at the bottom of a questionnaire's PDF:
 * "Digital ausgefüllt mit medicalforms.org am 14.01.2026 · PDF erstellt am 20.01.2026".
 */
export function pdfFooter(lang: Lang, answered: AnswerDays, profile: Profile, created = todayIso()): string {
  const S = STRINGS[lang];
  return [
    `${S.pdfFooter} ${answeredWhen(lang, answered)}`,
    S.pdfCreated(formatDate(created, lang)),
    helpNote(S, profile),
  ].filter(Boolean).join(' · ');
}
