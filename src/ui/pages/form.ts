// Filling in one questionnaire: the questions, a bar that shows progress and offers the next
// step, and the section that creates the PDF. Every answer is saved at once, on this device.
import { absoluteUrl, appPath } from '../../base';
import { answerExport, exportForm } from '../../core/export';
import {
  computeScores, editionFor, editionText, editionView, formLangs, openFields, progress, SCORING,
} from '../../core/model';
import type { Answers, FormSpec, Lang } from '../../core/types';
import { STRINGS, type Strings } from '../../i18n';
import { downloadBackup, formPdf, pdfFileName, toFile, withAnswerData } from '../../output';
import { infoHref, PATHS } from '../../paths';
import { deleteAnswers, deletesUnusedStorage, loadAnswers, loadProfile, saveAnswers } from '../../storage';
import { h, icon } from '../dom';
import { applyConditions, renderItems } from '../form-view';
import { formName, unclearedNotice } from '../forms';
import type { Group } from '../groups';
import { confirmed, link, pageHead, type PageContext } from '../page';
import { BOTTOM_BAR_HEIGHT, copyLinkButton, FINISH_ID, pdfMade, sendActions, showFinish, whoFor } from '../send';

/** A break after which the backup is mentioned to people whose browser removes unused data (see deletesUnusedStorage). */
const LONG_BREAK = 2 * 24 * 60 * 60 * 1000;

/** `group`: the bundle or collection the questionnaire is filled in as part of, if any. */
export function formPage(ctx: PageContext, form: FormSpec, group?: Group): { page: HTMLElement; bar: HTMLElement } {
  const { lang } = ctx;
  const S = STRINGS[lang];
  // Questions are shown in an official edition only; the UI language is just a preference.
  const { lang: formLang, edition, exact } = editionFor(form, lang);
  // Questions of this edition only (an edition may have a question the others lack).
  const view = editionView(form, formLang);
  const stored = loadAnswers(form);
  const answers: Answers = { ...stored?.answers };
  const path = group ? `${group.path}/${form.id}` : `/${form.id}`;

  // In a group the step after this questionnaire is the next one or, after the last, the overview
  // where one PDF for all is created. A single questionnaire gets its PDF on its own page.
  const index = group ? group.forms.indexOf(form) : -1;
  const nextForm = group && index >= 0 ? group.forms[index + 1] : undefined;
  const nextHref = group && (nextForm ? `${group.path}/${nextForm.id}` : `${group.path}#${FINISH_ID}`);

  // ----- the bar at the bottom: progress and one button for what helps next
  const scrollToFirstOpen = () => {
    const first = openFields(view, answers)[0];
    const el = first && document.querySelector<HTMLElement>(`[data-path="${CSS.escape(first.path)}"]`);
    if (!el) return;
    el.scrollIntoView({ block: 'center' });
    el.querySelector<HTMLInputElement>('input, textarea')?.focus({ preventScroll: true });
  };
  // Once everything is answered the bar offers the next step itself.
  const nextStep = nextHref
    ? link(ctx, nextHref, { class: 'btn small primary' }, nextForm ? S.next : S.done, icon('arrow'))
    : h('a', {
      class: 'btn small primary', href: `#${FINISH_ID}`,
      onclick: (e: Event) => { e.preventDefault(); showFinish(); },
    }, S.finish);
  const bar = bottomBar(S, { saved: !!stored, onNextOpen: scrollToFirstOpen, nextStep });

  // ----- the section below the questions: what is still open, and the PDF
  const finishStatus = h('p', { class: 'muted' });
  const scores = scoreBox(form, view, formLang);
  let finishInView = false;

  const refresh = () => {
    const p = progress(view, answers);
    const open = p.total - p.answered;
    // The button of a single questionnaire only scrolls to the send section, so it is offered only
    // while that section is out of view. (In a group it leads on to the next questionnaire.)
    bar.update(p, { nextStep: open === 0 && (!!group || !finishInView) });
    // A checklist (boxes to tick, nothing required) is never "all answered".
    finishStatus.textContent = p.total === 0 ? '' : open ? S.open(open) : S.allAnswered;
    finishStatus.hidden = p.total === 0;
    scores.update(answers);
  };
  const onChange = (fieldPath: string, value: string) => {
    answers[fieldPath] = value;
    saveAnswers(form, answers);
    // An answer can make further questions appear or disappear. The question just answered must
    // not move on screen while they do (browsers otherwise keep some later question in place).
    const answered = questions.querySelector<HTMLElement>(`[data-path="${CSS.escape(fieldPath)}"]`);
    const before = answered?.getBoundingClientRect().top;
    applyConditions(questions, answers);
    const moved = answered && before !== undefined ? answered.getBoundingClientRect().top - before : 0;
    if (moved) window.scrollBy({ top: moved, behavior: 'instant' });
    bar.showSaved();
    made.refresh();
    refresh();
  };
  const questions = h('form', { class: 'questions', lang: formLang, onsubmit: (e: Event) => e.preventDefault() },
    ...renderItems({ form: view, lang: formLang, answers, onChange, messages: S }, view.items));

  const makePdf = async (missing: Set<string>) => {
    const profile = loadProfile();
    // Every answer is stored at once, with its time; an untouched questionnaire gives an empty form.
    const current = loadAnswers(form) ?? { answers: {}, updatedAt: new Date().toISOString() };
    const pdf = await formPdf(form, formLang, current, profile, lang, missing);
    const data = answerExport(profile, [exportForm(form, formLang, current)]);
    return toFile(await withAnswerData(pdf, data), pdfFileName(formName(form), profile));
  };
  // "Made into a PDF on …, start again?": on top, where a later visit starts; once a PDF is
  // created during this visit it moves next to the buttons.
  const made = pdfMade(ctx, [form]);
  const sendThis = sendActions(S, {
    title: formName(form), forms: [form], make: makePdf, note: group?.note,
    onCreated: () => { made.refresh(); finish.append(made.el); },
  });
  const finish = h('section', { class: 'finish', id: FINISH_ID },
    h('h2', {}, S.finish),
    finishStatus,
    scores.el,
    whoFor(ctx),
    nextHref
      ? [
        link(ctx, nextHref, { class: 'next-link primary' },
          ...(nextForm ? [h('span', { class: 'small' }, S.next), h('span', {}, formName(nextForm))] : [h('span', {}, S.toSendAll)]),
          icon('arrow')),
        h('details', { class: 'quiet' }, h('summary', {}, S.sendThisOnly), sendThis),
      ]
      : sendThis);
  onVisibilityChange(finish, (visible) => { finishInView = visible; refresh(); });
  refresh();

  const page = h('main', {},
    pageHead(ctx, {
      back: group ? { href: group.path, label: group.title } : { href: PATHS.home, label: S.home },
      note: group ? S.formOf(index + 1, group.forms.length) : undefined,
      title: formName(form),
      action: h('div', { class: 'head-actions' },
        link(ctx, infoHref(form.id, appPath()), { class: 'btn ghost small' }, icon('info'), h('span', {}, S.info)),
        group?.fromPractice ? null : copyLinkButton(S, absoluteUrl(path))),
    }),
    // The full title as printed on the form (it may say who the form is for); lists use the short name.
    edition.title === formName(form) ? null : h('p', { class: 'form-title', lang: formLang }, edition.title),
    exact ? null : h('p', { class: 'notice' }, S.onlyIn(formLangs(form).map((l) => S.langNames[l]).join(', '))),
    unclearedNotice(S, edition),
    made.el,
    // Coming back after days to answers that exist only here, in a browser that removes them after
    // a week without a visit. Breaks of hours, the usual case, need no remark.
    stored && !stored.pdfAt && Date.now() - Date.parse(stored.updatedAt) > LONG_BREAK && deletesUnusedStorage() ? h('p', { class: 'muted small' },
      `${S.unusedStorage} `, h('button', { type: 'button', class: 'link', onclick: downloadBackup }, S.backup)) : null,
    questions,
    finish,
    h('footer', { class: 'page-foot' },
      h('button', {
        type: 'button', class: 'link danger',
        onclick: confirmed(S, S.deleteConfirm, S.deleteForm, () => { deleteAnswers(form); ctx.go(appPath()); }),
      }, S.deleteForm)));
  return { page, bar: bar.el };
}

/** The bar fixed to the bottom of the window: progress, "saved", "next open question", the next step. */
function bottomBar(S: Strings, o: { saved: boolean; onNextOpen: () => void; nextStep: HTMLElement }) {
  const meter = h('progress', { max: 1, value: 0, 'aria-label': S.progress });
  const count = h('span', { class: 'count' });
  const saved = h('span', { class: 'saved', hidden: !o.saved, title: S.saved }, icon('check'), h('span', {}, S.saved));
  const nextOpen = h('button', { type: 'button', class: 'btn small', onclick: o.onNextOpen }, S.nextOpen);
  const el = h('section', { class: 'bottom-bar', 'aria-label': S.progress },
    h('div', { class: 'bottom-inner' },
      h('div', { class: 'progress-wrap' }, meter, h('div', { class: 'bar-text' }, count, saved)),
      nextOpen,
      o.nextStep));
  return {
    el,
    showSaved: () => { saved.hidden = false; },
    update(p: { answered: number; total: number }, show: { nextStep: boolean }) {
      meter.max = p.total;
      meter.value = p.answered;
      count.textContent = `${p.answered}/${p.total}`;
      meter.setAttribute('aria-valuetext', S.coverAnswered(p.answered, p.total));
      meter.hidden = count.hidden = p.total === 0;
      nextOpen.hidden = p.answered === p.total;
      o.nextStep.hidden = !show.nextStep;
    },
  };
}

/** The instrument's scores; stays empty and hidden while SCORING is switched off (see core/model.ts). */
function scoreBox(form: FormSpec, view: FormSpec, formLang: Lang) {
  const defined = SCORING ? form.scores ?? [] : [];
  const el = h('div', { class: 'scores', lang: formLang, hidden: defined.length === 0 });
  const update = (answers: Answers) => {
    const values = computeScores(view, answers);
    el.replaceChildren(...defined.map((score) => h('p', {},
      h('strong', {}, `${editionText(score.label, formLang)}: ${values[score.id] ?? '–'}`),
      score.note ? h('span', { class: 'muted' }, ` ${editionText(score.note, formLang)}`) : null)));
  };
  return { el, update };
}

/** Reports whether most of `el` is on screen above the bottom bar; stops once `el` has left the page. */
function onVisibilityChange(el: HTMLElement, report: (visible: boolean) => void) {
  if (typeof IntersectionObserver !== 'function') return;
  const observer = new IntersectionObserver(([entry]) => {
    if (!el.isConnected) { observer.disconnect(); return; }
    report(entry.isIntersecting);
  }, { rootMargin: `0px 0px -${BOTTOM_BAR_HEIGHT}px 0px`, threshold: 0.6 });
  observer.observe(el);
}
