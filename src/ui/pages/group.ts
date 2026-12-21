// Overview of a bundle or of a collection from a practice: a guided flow through its
// questionnaires (details once, then one after the other) that ends with one PDF for all.
import { absoluteUrl } from '../../base';
import { fullName } from '../../core/values';
import { STRINGS } from '../../i18n';
import { PATHS, profileHref } from '../../paths';
import { loadProfile } from '../../storage';
import { h, icon } from '../dom';
import { formRow, isDone, isStarted } from '../forms';
import type { Group } from '../groups';
import { confirmed, link, pageHead, type PageContext } from '../page';
import { combinedPdf, copyLinkButton, FINISH_ID, pdfMade, sendActions, whoFor } from '../send';

export function groupPage(ctx: PageContext, group: Group): HTMLElement {
  const { lang } = ctx;
  const S = STRINGS[lang];
  const members = group.forms;
  const hasName = !!fullName(loadProfile());
  const started = members.some(isStarted);
  const doneCount = members.filter((form) => isDone(form, lang)).length;
  const allDone = members.length > 0 && doneCount === members.length;

  // "Start" / "Next" leads to the first questionnaire that is not done, via "My details" if the name is missing.
  const nextOpen = members.find((form) => !isDone(form, lang));
  const nextPath = nextOpen && `${group.path}/${nextOpen.id}`;
  const startHref = nextPath && (hasName ? nextPath : profileHref(nextPath));
  // A practice may send the same link again weeks later: offer to start all over.
  const made = pdfMade(ctx, members);

  return h('main', {},
    pageHead(ctx, {
      back: { href: PATHS.home, label: S.home },
      note: group.fromPractice ? S.fromPractice : undefined,
      title: group.title,
      action: group.fromPractice ? null : copyLinkButton(S, absoluteUrl(group.path)),
      sub: group.fromPractice ? S.collectionIntro(members.length) : group.description,
    }),
    group.missing.length ? h('p', { class: 'notice' }, S.missingForms(group.missing.join(', '))) : null,
    made.el,
    started || hasName ? whoFor(ctx) : null,
    h('div', { class: 'group-progress' },
      h('span', { class: 'muted' }, S.doneOf(doneCount, members.length)),
      startHref ? link(ctx, startHref, { class: 'btn primary' }, started ? S.next : S.start, icon('arrow')) : null),
    h('ul', { class: 'rows' }, ...members.map((form) => formRow(ctx, form, `${group.path}/${form.id}`))),
    // The PDF is offered once there is something to put into it, and becomes the main action when all is done.
    started ? h('section', { class: allDone ? 'finish ready' : 'finish', id: FINISH_ID },
      h('h2', {}, allDone ? S.allDoneSend : S.bundleAll),
      allDone ? null : h('p', { class: 'muted small' }, S.sendEarly(members.length - doneCount)),
      sendActions(S, {
        title: group.title,
        forms: members,
        make: (missing) => combinedPdf(lang, group.title, members, missing),
        note: group.note,
        primary: allDone,
        onCreated: made.refresh,
      })) : null,
    group.onRemove ? h('footer', { class: 'page-foot' },
      h('button', {
        type: 'button', class: 'link danger',
        onclick: confirmed(S, S.removeCollectionConfirm, S.removeCollection, () => { group.onRemove!(); ctx.go(PATHS.home); }),
      }, S.removeCollection)) : null);
}
