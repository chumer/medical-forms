// How a questionnaire appears in lists: its name, its progress, its row.
import { appPath } from '../base';
import { forms, REVIEW, SHOW_UNCLEARED } from '../catalog';
import { editionFor, editionView, isPublishable, progress, questionCount as countQuestions } from '../core/model';
import type { Edition, FormSpec, Lang } from '../core/types';
import type { Strings } from '../i18n';
import { STRINGS } from '../i18n';
import { mailtoHref } from '../output';
import { infoHref } from '../paths';
import { SITE } from '../site';
import { deleteAnswers, loadAnswers } from '../storage';
import { h, icon } from './dom';
import { confirmed, link, type PageContext } from './page';

/**
 * A questionnaire is called by its short name everywhere, in every language ("PHQ-9").
 * Its full title, developers and source are on the information page (/<id>/info).
 */
export const formName = (form: FormSpec) => form.instrument.name;

/** All questionnaires, by name; numbers sort by value (PHQ-9 before PHQ-15). */
export function sortedForms(): FormSpec[] {
  return [...forms.values()].sort((a, b) => formName(a).localeCompare(formName(b), 'en', { numeric: true }));
}

/** The questionnaire as shown for this UI language (see editionView). */
export const viewFor = (form: FormSpec, lang: Lang) => editionView(form, editionFor(form, lang).lang);

/** Number of questions of the edition shown in this language. */
export const questionCount = (form: FormSpec, lang: Lang) => countQuestions(viewFor(form, lang));

export const isStarted = (form: FormSpec) => !!loadAnswers(form);

/** Progress of the answers stored on this device; undefined if the questionnaire was not started. */
export function storedProgress(form: FormSpec, lang: Lang) {
  const stored = loadAnswers(form);
  return stored && progress(viewFor(form, lang), stored.answers);
}

export function isDone(form: FormSpec, lang: Lang): boolean {
  const p = storedProgress(form, lang);
  return !!p && p.answered === p.total;
}

/** "Fertig" or "3/9"; nothing if the questionnaire was not started. */
function statusChip(form: FormSpec, lang: Lang) {
  const p = storedProgress(form, lang);
  if (!p) return null;
  return p.answered === p.total
    ? h('span', { class: 'chip done' }, icon('check'), STRINGS[lang].statusDone)
    : h('span', { class: 'chip progress' }, `${p.answered}/${p.total}`);
}

/** The small (i) button that leads to the information page and back to the current page. */
export function infoLink(ctx: PageContext, form: FormSpec) {
  const label = STRINGS[ctx.lang].aboutForm(formName(form));
  return link(ctx, infoHref(form.id, appPath()), { class: 'info-link', title: label, 'aria-label': label }, icon('info'));
}

/** List row of a questionnaire: name, status or number of questions, "start over" and information. */
export function formRow(ctx: PageContext, form: FormSpec, href: string) {
  const S = STRINGS[ctx.lang];
  const name = formName(form);
  const reset = () => { deleteAnswers(form); ctx.go(appPath() + location.search); };
  return h('li', { class: 'row-wrap' },
    link(ctx, href, { class: 'row' },
      h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, name)),
      h('span', { class: 'row-meta' },
        statusChip(form, ctx.lang) ?? h('span', { class: 'small' }, S.questionCount(questionCount(form, ctx.lang))),
        icon('arrow'))),
    // Start over: only offered when there is something to delete.
    isStarted(form) ? h('button', {
      type: 'button', class: 'info-link row-reset', title: S.reset, 'aria-label': `${name}: ${S.reset}`,
      onclick: confirmed(S, S.resetConfirm(name), S.reset, reset),
    }, icon('reset')) : null,
    infoLink(ctx, form));
}

/** "Fehlt ein Fragebogen? Per E-Mail vorschlagen" – opens an email to the operator of the site. */
export function suggestLine(S: Strings) {
  return h('p', { class: 'muted small suggest' },
    `${S.suggestQuestion} `,
    h('a', { href: mailtoHref(SITE.operator.email, S.suggestSubject) }, S.suggestLink));
}

/** Address of an email with feedback to the operator; also the footer link on every page. */
export const feedbackHref = (S: Strings) => mailtoHref(SITE.operator.email, S.feedbackSubject);

/**
 * Asks for feedback by email. The site counts no visits and measures no use, so a message
 * is the only way the operator learns whether it helps. `text` is the wording for the place.
 */
export function feedbackNote(S: Strings, text: string) {
  return h('p', { class: 'feedback' }, `${text} `, h('a', { href: feedbackHref(S) }, S.feedbackLink));
}

/** Dev server and preview builds: marks an edition that production builds leave out. */
export function unclearedNotice(S: Strings, edition: Edition) {
  return SHOW_UNCLEARED && !isPublishable(edition) ? h('p', { class: 'notice warn' }, REVIEW ? S.reviewForm : S.notCleared) : null;
}
