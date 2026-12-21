// For practices: pick questionnaires, say how the PDF should come back and get one link for patients,
// also as a QR code.
// The link carries everything in its fragment (see core/collections.ts); nothing is stored on a server.
import { absoluteUrl } from '../../base';
import { bundles, forms } from '../../catalog';
import { collectionLink, MAX_NOTE, MAX_TITLE } from '../../core/collections';
import { qrModules } from '../../core/qr';
import { formLangs, tr } from '../../core/model';
import { isLang, LANGS } from '../../core/types';
import { STRINGS, type Strings } from '../../i18n';
import { PATHS } from '../../paths';
import { downloadFile, fileSlug } from '../../output';
import { loadComposeDraft, saveComposeDraft } from '../../storage';
import { h, icon, nextId } from '../dom';
import { feedbackNote, formName, infoLink, questionCount, sortedForms } from '../forms';
import { link, pageHead, type PageContext } from '../page';
import { qrPng, qrSvg } from '../qr';
import { copyLinkButton } from '../send';

export function composePage(ctx: PageContext): HTMLElement {
  const { lang } = ctx;
  const S = STRINGS[lang];
  // The last composition is kept on this device, so the link can be adjusted later.
  const draft = loadComposeDraft() ?? { title: '', forms: [] };
  const state = { title: draft.title, forms: draft.forms.filter((id) => forms.has(id)), note: draft.note, lang: draft.lang };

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

  // ----- step 2: what patients see
  const title = h('input', { id: nextId('c'), type: 'text', maxlength: MAX_TITLE, placeholder: S.composeTitlePlaceholder });
  title.value = state.title;
  const patientLang = h('select', { id: nextId('c') },
    h('option', { value: '' }, S.composeLangAuto),
    ...LANGS.map((l) => h('option', { value: l }, S.langNames[l])));
  patientLang.value = state.lang ?? '';
  // The app names no channel for the PDF; the practice says which one it provides for health data.
  const note = h('textarea', { id: nextId('c'), rows: 2, maxlength: MAX_NOTE, placeholder: S.composeNotePlaceholder });
  note.value = state.note ?? '';

  // ----- step 3: the link
  const linkField = h('input', {
    type: 'text', readonly: true, class: 'link-out', 'aria-label': S.composeLinkLabel, onfocus: () => linkField.select(),
  });
  const summary = h('p', { class: 'small' });
  const actions = h('div', { class: 'actions' });
  const qr = h('div', { class: 'qr' });

  /** Read the inputs into `state`, remember it and rebuild the link. */
  const update = () => {
    // Keep the order in which questionnaires were ticked.
    const ticked = picks.filter((p) => p.box.checked).map((p) => p.box.value);
    state.forms = [...state.forms.filter((id) => ticked.includes(id)), ...ticked.filter((id) => !state.forms.includes(id))];
    state.title = title.value;
    state.lang = isLang(patientLang.value) ? patientLang.value : undefined;
    state.note = note.value.trim() || undefined;
    saveComposeDraft(state);

    const ready = state.forms.length > 0;
    const url = ready ? collectionLink(absoluteUrl(''), state) : '';
    linkField.value = url;
    linkField.hidden = !ready;
    summary.textContent = ready
      ? `${S.formCount(state.forms.length)}: ${state.forms.map((id) => formName(forms.get(id)!)).join(' → ')}`
      : S.composePickFirst;
    // The link is named in the patients' language if one is set.
    const name = state.title || STRINGS[state.lang ?? lang].practiceCollection;
    actions.replaceChildren(...(ready ? linkActions(S, url, name) : []));
    qr.replaceChildren(...(ready ? linkQr(S, url, name) : []));
    qr.hidden = !ready;
  };
  for (const input of [title, patientLang, note]) input.addEventListener('input', update);
  for (const pick of picks) pick.box.addEventListener('change', update);
  update();

  const field = (label: string, control: HTMLElement, hint?: string) => {
    const hintLine = hint ? h('p', { class: 'muted small', id: nextId('c') }, hint) : null;
    if (hintLine) control.setAttribute('aria-describedby', hintLine.id);
    return h('div', { class: 'field' }, h('label', { for: control.id }, label), control, hintLine);
  };
  return h('main', {},
    pageHead(ctx, { back: { href: PATHS.home, label: S.home }, title: S.composeHeading, sub: S.composeHint }),
    h('h2', {}, `1 · ${S.composeStep1}`),
    presets.length ? h('div', { class: 'actions' }, h('span', { class: 'muted small presets-label' }, S.composePresets), ...presets) : null,
    h('div', { class: 'rows picks' }, ...picks.map((p) => p.row)),
    h('h2', {}, `2 · ${S.composeStep2}`),
    h('div', { class: 'fields' },
      field(S.composeTitle, title),
      field(S.composeLang, patientLang),
      field(S.composeNote, note, S.composeNoteHint)),
    h('section', { class: 'finish' },
      h('h2', {}, `3 · ${S.composeStep3}`),
      summary,
      linkField,
      actions,
      qr,
      h('p', { class: 'muted small' }, S.composePrivacy),
      h('p', { class: 'small' }, link(ctx, PATHS.read, { class: 'link' }, S.readLink))),
    feedbackNote(S, S.feedbackPractice));
}

/** Ways to pass the link on: copy, share sheet (where available), and a preview. */
function linkActions(S: Strings, url: string, title: string) {
  const canShare = typeof navigator.share === 'function';
  return [
    copyLinkButton(S, url, 'btn primary'),
    canShare ? h('button', {
      type: 'button', class: 'btn', onclick: () => navigator.share({ title, url }).catch(() => undefined),
    }, icon('share'), S.composeShare) : null,
    h('a', { class: 'btn ghost', href: url, target: '_blank', rel: 'noopener' }, S.composePreview),
  ].filter((el) => el !== null);
}

/** The link as a QR code, for a notice in the waiting room or a letter; made here, on the device. */
function linkQr(S: Strings, url: string, title: string) {
  const modules = qrModules(url);
  if (!modules) return [h('p', { class: 'muted small' }, S.composeQrTooLong)];
  const download = h('button', {
    type: 'button', class: 'btn',
    onclick: async () => downloadFile(await qrPng(modules, `QR-Code_${fileSlug(title).slice(0, 60)}.png`)),
  }, icon('down'), S.composeQrDownload);
  return [
    qrSvg(modules, S.composeQrLabel),
    h('div', { class: 'qr-text' }, h('p', { class: 'small' }, S.composeQrHint), download),
  ];
}
