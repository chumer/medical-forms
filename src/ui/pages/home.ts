import { bundles, REVIEW } from '../../catalog';
import { STRINGS } from '../../i18n';
import { PATHS } from '../../paths';
import { loadCollections } from '../../storage';
import { h, icon } from '../dom';
import { feedbackNote, formRow, isDone, isStarted, sortedForms, suggestLine } from '../forms';
import { bundleGroup, collectionGroup, type Group } from '../groups';
import { link, pageHead, type PageContext } from '../page';
import { combinedPdf, sendActions, whoFor } from '../send';

const QUESTIONNAIRES_ID = 'questionnaires';

export function homePage(ctx: PageContext): HTMLElement {
  const { lang } = ctx;
  const S = STRINGS[lang];
  const received = loadCollections().map((c) => collectionGroup(c, lang)).filter((g) => g.forms.length);
  const curated = [...bundles.values()].map((b) => bundleGroup(b, lang)).filter((g) => g.forms.length);
  const all = sortedForms();
  const mine = all.filter(isStarted);

  const guide = (title: string, steps: string[], ...actions: HTMLElement[]) =>
    h('section', { class: 'guide' },
      h('h2', {}, title),
      h('ol', {}, ...steps.map((step) => h('li', {}, step))),
      h('div', { class: 'guide-actions' }, ...actions));
  const toQuestionnaires = h('a', {
    class: 'btn primary', href: `#${QUESTIONNAIRES_ID}`,
    onclick: (e: Event) => {
      e.preventDefault();
      const list = document.getElementById(QUESTIONNAIRES_ID);
      list?.scrollIntoView();
      list?.focus({ preventScroll: true });
    },
  }, S.patientCta, icon('down'));

  return h('main', { class: 'home' },
    pageHead(ctx, { title: S.tagline, sub: S.taglineSub }),
    REVIEW ? h('p', { class: 'notice warn' }, S.reviewSite) : null,
    h('p', { class: 'promise' }, icon('check'), h('span', {}, h('strong', {}, S.promiseTitle), ` ${S.promiseText}`)),
    received.length ? [h('h2', {}, S.fromPractice), groupRows(ctx, received)] : null,
    h('div', { class: 'guides' },
      guide(S.forPatients, S.patientSteps, toQuestionnaires),
      guide(S.forPractices, S.practiceSteps,
        link(ctx, PATHS.compose, { class: 'btn' }, S.practiceCta, icon('arrow')),
        link(ctx, PATHS.read, { class: 'btn ghost' }, S.readHeading))),
    h('h2', { id: QUESTIONNAIRES_ID, tabindex: -1 }, S.questionnaires),
    h('ul', { class: 'rows' }, ...all.map((form) => formRow(ctx, form, `/${form.id}`))),
    suggestLine(S),
    // Several questionnaires filled in without a practice link: one PDF for all of them.
    mine.length > 1 ? h('section', { class: 'finish' },
      h('h2', {}, S.mineAll(mine.length)),
      whoFor(ctx),
      sendActions(S, { title: S.mineTitle, forms: mine, make: (missing) => combinedPdf(lang, S.mineTitle, mine, missing), primary: false })) : null,
    curated.length ? [h('h2', {}, S.collections), groupRows(ctx, curated)] : null,
    feedbackNote(S, S.feedbackBrief));
}

/** Rows of bundles or collections: title, number of questionnaires, how many are done. */
function groupRows(ctx: PageContext, groups: Group[]) {
  const S = STRINGS[ctx.lang];
  return h('ul', { class: 'rows' }, ...groups.map((group) => {
    const total = group.forms.length;
    const done = group.forms.filter((form) => isDone(form, ctx.lang)).length;
    return h('li', {}, link(ctx, group.path, { class: 'row' },
      h('span', { class: 'row-main' },
        h('span', { class: 'row-title' }, group.title),
        h('span', { class: 'row-sub' }, S.formCount(total))),
      h('span', { class: 'row-meta' },
        done ? h('span', { class: done === total ? 'chip done' : 'chip progress' }, `${done}/${total}`) : null,
        icon('arrow'))));
  }));
}
