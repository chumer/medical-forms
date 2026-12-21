// For practices: pick questionnaires, add the return address and get one link for patients.
// The link carries everything in its fragment (see core/collections.ts); nothing is stored on a server.
import { absoluteUrl } from '../../base';
import { bundles, forms } from '../../catalog';
import { collectionLink, isEmail, MAX_TITLE } from '../../core/collections';
import { formLangs, tr } from '../../core/model';
import { isLang, LANGS } from '../../core/types';
import { STRINGS, type Strings } from '../../i18n';
import { mailtoHref } from '../../output';
import { PATHS } from '../../paths';
import { loadComposeDraft, saveComposeDraft } from '../../storage';
import { h, icon, nextId } from '../dom';
import { formName, infoLink, questionCount, sortedForms } from '../forms';
import { pageHead, type PageContext } from '../page';
import { copyLinkButton } from '../send';

export function composePage(ctx: PageContext): HTMLElement {
  const { lang } = ctx;
  const S = STRINGS[lang];
  // The last composition is kept on this device, so the link can be adjusted later.
  const draft = loadComposeDraft() ?? { title: '', forms: [] };
  const state = { ...draft, forms: draft.forms.filter((id) => forms.has(id)) };

  // ----- step 1: questionnaires
  const picks = sortedForms().map((form) => {
    const box = h('input', { type: 'checkbox', value: form.id, checked: state.forms.includes(form.id) });
    const row = h('div', { class: 'row-wrap' },
      h('label', { class: 'pick' }, box,
        h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, formName(form))),
        h('span', { class: 'row-meta' },
          h('span', { class: 'small' }, S.questionCount(questionCount(form, lang))),
          ...formLangs(form).map((l) => h('span', { class: 'lang-code', title: S.langNames[l] }, l.toUpperCase())))),
      infoLink(ctx, form));
    return { box, row };
  });
  // Ready-made sets tick their questionnaires.
  const presets = [...bundles.values()].map((bundle) => h('button', {
    type: 'button', class: 'btn small',
    onclick: () => {
      for (const pick of picks) if (bundle.forms.includes(pick.box.value)) pick.box.checked = true;
      state.forms = [...new Set([...state.forms, ...bundle.forms.filter((id) => forms.has(id))])];
      update();
    },
  }, tr(bundle.title, lang)));

  // ----- step 2: where the PDF goes back to
  const email = h('input', {
    id: nextId('c'), type: 'text', inputmode: 'email', autocomplete: 'email', autocapitalize: 'none', spellcheck: 'false',
    placeholder: S.emailPlaceholder,
  });
  email.value = state.recipient ?? '';
  const emailHint = h('p', { class: 'muted small' }, S.composeEmailHint);
  const title = h('input', { id: nextId('c'), type: 'text', maxlength: MAX_TITLE, placeholder: S.composeTitlePlaceholder });
  title.value = state.title;
  const patientLang = h('select', { id: nextId('c') },
    h('option', { value: '' }, S.composeLangAuto),
    ...LANGS.map((l) => h('option', { value: l }, S.langNames[l])));
  patientLang.value = state.lang ?? '';

  // ----- step 3: the link
  const linkField = h('input', {
    type: 'text', readonly: true, class: 'link-out', 'aria-label': S.composeLinkLabel, onfocus: () => linkField.select(),
  });
  const summary = h('p', { class: 'small' });
  const actions = h('div', { class: 'actions' });

  /** Read the inputs into `state`, remember it and rebuild the link. */
  const update = () => {
    // Keep the order in which questionnaires were ticked.
    const ticked = picks.filter((p) => p.box.checked).map((p) => p.box.value);
    state.forms = [...state.forms.filter((id) => ticked.includes(id)), ...ticked.filter((id) => !state.forms.includes(id))];
    state.title = title.value;
    state.lang = isLang(patientLang.value) ? patientLang.value : undefined;

    const address = email.value.trim();
    const badAddress = !!address && !isEmail(address);
    state.recipient = address && !badAddress ? address : undefined;
    emailHint.textContent = badAddress ? S.composeBadEmail : S.composeEmailHint;
    emailHint.className = badAddress ? 'field-error' : 'muted small';
    if (badAddress) email.setAttribute('aria-invalid', 'true');
    else email.removeAttribute('aria-invalid');

    saveComposeDraft(state);

    const ready = state.forms.length > 0;
    const url = ready ? collectionLink(absoluteUrl(''), state) : '';
    linkField.value = url;
    linkField.hidden = !ready;
    summary.textContent = ready
      ? `${S.formCount(state.forms.length)}: ${state.forms.map((id) => formName(forms.get(id)!)).join(' → ')}`
      : S.composePickFirst;
    // The message to patients is written in their language if one is set.
    const P = STRINGS[state.lang ?? lang];
    actions.replaceChildren(...(ready ? linkActions(S, url, state.title || P.practiceCollection, P.composeEmailBody) : []));
  };
  for (const input of [title, email, patientLang]) input.addEventListener('input', update);
  for (const pick of picks) pick.box.addEventListener('change', update);
  update();

  const field = (label: string, control: HTMLElement, hint?: HTMLElement) =>
    h('div', { class: 'field' }, h('label', { for: control.id }, label), control, hint ?? null);
  return h('main', {},
    pageHead(ctx, { back: { href: PATHS.home, label: S.home }, title: S.composeHeading, sub: S.composeHint }),
    h('h2', {}, `1 · ${S.composeStep1}`),
    presets.length ? h('div', { class: 'actions' }, h('span', { class: 'muted small presets-label' }, S.composePresets), ...presets) : null,
    h('div', { class: 'rows picks' }, ...picks.map((p) => p.row)),
    h('h2', {}, `2 · ${S.composeStep2}`),
    h('div', { class: 'fields' },
      field(S.composeEmail, email, emailHint),
      field(S.composeTitle, title),
      field(S.composeLang, patientLang)),
    h('section', { class: 'finish' },
      h('h2', {}, `3 · ${S.composeStep3}`),
      summary,
      linkField,
      actions,
      h('p', { class: 'muted small' }, S.composePrivacy)));
}

/** Ways to pass the link on: copy, share sheet (where available), email, and a preview. */
function linkActions(S: Strings, url: string, title: string, emailBody: Strings['composeEmailBody']) {
  const canShare = typeof navigator.share === 'function';
  return [
    copyLinkButton(S, url, 'btn primary'),
    canShare ? h('button', {
      type: 'button', class: 'btn', onclick: () => navigator.share({ title, url }).catch(() => undefined),
    }, icon('share'), S.composeShare) : null,
    h('a', { class: 'btn', href: mailtoHref(undefined, title, emailBody(title, url)) }, icon('mail'), S.composeSendEmail),
    h('a', { class: 'btn ghost', href: url, target: '_blank', rel: 'noopener' }, S.composePreview),
  ].filter((el) => el !== null);
}
