// "My details": name, date of birth and whether someone helps, for the PDFs; and the stored data.
import { appPath } from '../../base';
import { COLLECTION_PATH } from '../../core/collections';
import { STRINGS } from '../../i18n';
import { downloadFile } from '../../output';
import { deleteAll, exportAll, importAll, loadProfile, saveProfile } from '../../storage';
import { h, nextId } from '../dom';
import { dateInput, errorLine, setError } from '../inputs';
import { confirmed, pageHead, statusLine, type PageContext } from '../page';

/** Longest text for "who helps"; it is printed in the small footer line of the PDFs. */
const MAX_HELPER = 60;

/** `next` is where the page leads back to, e.g. the questionnaire the person came from. */
export function profilePage(ctx: PageContext, next: string): HTMLElement {
  const S = STRINGS[ctx.lang];
  const profile = loadProfile();
  // On the way into a practice collection the name is needed.
  const inCollection = next.startsWith(`/${COLLECTION_PATH}/`);
  const save = (key: 'firstName' | 'lastName' | 'birthdate' | 'helper', value: string) =>
    saveProfile({ ...loadProfile(), [key]: value.trim() || undefined });

  // Checked by the app, not by the browser: its messages would be in the browser's language.
  // A check shows or clears the field's message and returns the element to focus if the value is invalid.
  const checks: (() => HTMLElement | undefined)[] = [];

  const textField = (
    key: 'firstName' | 'lastName', label: string, o: { autocomplete: string; required?: boolean },
  ) => {
    const id = nextId('p');
    const error = errorLine();
    const input = h('input', {
      id, type: 'text', autocomplete: o.autocomplete, spellcheck: 'false', 'aria-required': o.required ? 'true' : undefined,
      // Saved while typing; a message that is already shown is updated, a new one only appears on "done".
      oninput: () => { save(key, input.value); if (!error.hidden) check(); },
    });
    input.value = profile[key] ?? '';
    const check = () => {
      const value = input.value.trim();
      const message = o.required && !value ? S.required : '';
      setError(input, error, message);
      return message ? input : undefined;
    };
    checks.push(check);
    return h('div', { class: 'field' }, h('label', { for: id }, label), input, error);
  };

  const firstName = textField('firstName', S.firstName, { autocomplete: 'given-name', required: inCollection });
  const lastName = textField('lastName', S.lastName, { autocomplete: 'family-name', required: inCollection });
  const birthLabel = nextId('p');
  const birth = dateInput(S.date, profile.birthdate ?? '', (iso) => save('birthdate', iso), birthLabel, 'bday');
  checks.push(() => (birth.validate() ? undefined : (birth.el.querySelector('input') as HTMLElement)));

  // Someone helps with filling in (a relative, a carer): a tick, and who it is if the person wants to say.
  const helperId = nextId('p');
  const helper = h('input', {
    id: helperId, type: 'text', maxlength: MAX_HELPER, placeholder: S.helperPlaceholder, oninput: () => save('helper', helper.value),
  });
  helper.value = profile.helper ?? '';
  const helperField = h('div', { class: 'field', hidden: !profile.helped }, h('label', { for: helperId }, S.helperWho), helper);
  const helped = h('input', {
    type: 'checkbox', checked: !!profile.helped,
    onchange: () => {
      saveProfile({ ...loadProfile(), helped: helped.checked || undefined });
      helperField.hidden = !helped.checked;
    },
  });
  const helpedField = h('div', { class: 'field' },
    h('label', { class: 'check' }, helped, h('span', {}, S.helpedLabel, h('span', { class: 'muted small check-hint' }, S.helpedHint))));

  const submit = (e: Event) => {
    e.preventDefault();
    const invalid = checks.map((check) => check()).filter(Boolean);
    if (invalid.length) invalid[0]!.focus();
    else ctx.go(next);
  };
  return h('main', {},
    pageHead(ctx, { back: { href: next, label: S.back }, title: S.me, sub: inCollection ? S.meHintPractice : S.meHint }),
    h('form', { class: 'fields', novalidate: true, onsubmit: submit },
      firstName,
      lastName,
      h('div', { class: 'field' }, h('span', { class: 'label', id: birthLabel }, S.birthdate), birth.el),
      helpedField,
      helperField,
      h('div', { class: 'actions' }, h('button', { type: 'submit', class: 'btn primary' }, inCollection ? S.next : S.done))),
    inCollection ? null : h('footer', { class: 'page-foot' }, manageData(ctx)));
}

/** Backup, restore and delete everything the app stored on this device. */
function manageData(ctx: PageContext) {
  const S = STRINGS[ctx.lang];
  const message = statusLine();
  const reload = () => ctx.go(appPath());
  const backup = () => downloadFile(new File([exportAll()], 'medicalforms-backup.json', { type: 'application/json' }));
  const file = h('input', {
    type: 'file', accept: 'application/json,.json', hidden: true,
    onchange: async () => {
      const chosen = file.files?.[0];
      if (!chosen) return;
      try { importAll(await chosen.text()); reload(); } catch { message.textContent = S.restoreFailed; }
    },
  });
  return h('details', { class: 'quiet' },
    h('summary', {}, S.manage),
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn small', onclick: backup }, S.backup),
      h('button', { type: 'button', class: 'btn small', onclick: () => file.click() }, S.restore),
      h('button', {
        type: 'button', class: 'btn small danger',
        onclick: confirmed(S, S.deleteAllConfirm, S.deleteAll, () => { deleteAll(); reload(); }),
      }, S.deleteAll)),
    file,
    message);
}
