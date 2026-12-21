// Inputs and dialogs whose texts must follow the app language. The browser's own
// validation bubbles, date pickers and confirm()/prompt() dialogs use the browser's
// language instead, so none of them is used.
import { h, nextId } from './dom';

export interface DateLabels {
  day: string;
  month: string;
  year: string;
  /** Placeholders that show the expected digits, e.g. "TT", "MM", "JJJJ". */
  dayHint: string;
  monthHint: string;
  yearHint: string;
  invalid: string;
}

/**
 * Show or clear a message below a field and mark the field for assistive technology: invalid, and
 * described by the message, so the message is read again when the field is entered.
 */
export function setError(field: HTMLElement, error: HTMLElement, message: string) {
  error.textContent = message;
  error.hidden = !message;
  const controls = 'input, select, textarea';
  for (const input of field.matches(controls) ? [field] : field.querySelectorAll<HTMLElement>(controls)) {
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
    describe(input, error.id, !!message);
  }
}

/** Add an id to (or remove it from) the texts that describe a control. */
export function describe(control: HTMLElement, id: string, on = true) {
  const ids = new Set((control.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean));
  if (on) ids.add(id); else ids.delete(id);
  if (ids.size) control.setAttribute('aria-describedby', [...ids].join(' '));
  else control.removeAttribute('aria-describedby');
}

export const errorLine = () => h('p', { class: 'field-error', id: nextId('e'), role: 'alert', hidden: true });

/** "yyyy-mm-dd" for a date that exists (not the 31st of April) between 1900 and 2100. */
export function isoDate(day: string, month: string, year: string): string | undefined {
  if (!/^\d{1,2}$/.test(day) || !/^\d{1,2}$/.test(month) || !/^\d{4}$/.test(year)) return undefined;
  const [d, m, y] = [Number(day), Number(month), Number(year)];
  if (y < 1900 || y > 2100) return undefined;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return undefined;
  return `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/**
 * Date as three labelled number fields (day, month, year). Unlike <input type="date"> the
 * labels and the order do not depend on the browser's locale, and a birth year can be typed.
 * Stores an ISO date (yyyy-mm-dd) or '' while incomplete or invalid.
 * `labelledBy`: id of the text that names the date ("Date of birth"), announced with each part.
 */
export function dateInput(L: DateLabels, value: string, onChange: (iso: string) => void, labelledBy: string, autocomplete?: 'bday') {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const error = errorLine();
  const part = (label: string, hint: string, len: number, init: string, ac?: string) => {
    const id = nextId('d');
    const input = h('input', {
      id, type: 'text', inputmode: 'numeric', maxlength: len, placeholder: hint, autocomplete: ac ?? 'off',
      class: len === 4 ? 'date-year' : 'date-short',
    });
    input.value = init;
    return { input, el: h('div', { class: 'date-part' }, h('label', { for: id }, label), input) };
  };
  const day = part(L.day, L.dayHint, 2, m ? String(Number(m[3])) : '', autocomplete && 'bday-day');
  const month = part(L.month, L.monthHint, 2, m ? String(Number(m[2])) : '', autocomplete && 'bday-month');
  const year = part(L.year, L.yearHint, 4, m ? m[1] : '', autocomplete && 'bday-year');
  const parts = [day, month, year];
  const wrap = h('div', { class: 'date-parts', role: 'group', 'aria-labelledby': labelledBy }, ...parts.map((p) => p.el));
  const state = () => {
    const [d, mo, y] = parts.map((p) => p.input.value.trim());
    const empty = !d && !mo && !y;
    return { empty, iso: isoDate(d, mo, y) };
  };
  /** True if empty or a valid date; shows the message otherwise. */
  const validate = () => {
    const s = state();
    setError(wrap, error, s.empty || s.iso ? '' : L.invalid);
    return s.empty || !!s.iso;
  };
  parts.forEach((p, i) => {
    p.input.addEventListener('input', () => {
      p.input.value = p.input.value.replace(/\D/g, '');
      const s = state();
      onChange(s.iso ?? '');
      if (s.empty || s.iso) setError(wrap, error, '');
      // Move on when a part is complete: all digits typed, or a first digit that cannot start a
      // longer number (a day beginning with 4–9, a month beginning with 2–9).
      const typed = p.input.value;
      const full = typed.length === p.input.maxLength || (i === 0 && Number(typed) > 3) || (i === 1 && Number(typed) > 1);
      if (full && i < 2 && document.activeElement === p.input) parts[i + 1].input.focus();
    });
  });
  wrap.addEventListener('focusout', (e) => { if (!wrap.contains((e as FocusEvent).relatedTarget as Node | null)) validate(); });
  return { el: h('div', {}, wrap, error), validate };
}

/** Number typed with a decimal comma or point; undefined if the text is not a number. */
export function parseNumber(raw: string): number | undefined {
  const t = raw.trim().replace(/\s/g, '');
  if (!/^[-+]?\d+([.,]\d+)?$/.test(t)) return undefined;
  return Number(t.replace(',', '.'));
}

export interface DialogLabels { cancel: string; close: string }

/** `content` starts with the text that names the dialog. */
function dialog(content: HTMLElement[], buttons: HTMLElement[]) {
  content[0].id ||= nextId('dlg');
  const d = h('dialog', { class: 'dialog', 'aria-labelledby': content[0].id },
    h('div', { class: 'dialog-body' }, ...content),
    h('div', { class: 'actions' }, ...buttons));
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  return d;
}

/** Replacement for confirm(): the buttons are in the app language. */
export function askConfirm(L: DialogLabels, message: string, confirmLabel: string): Promise<boolean> {
  return new Promise((resolve) => {
    let result = false;
    const yes = h('button', { type: 'button', class: 'btn danger', onclick: () => { result = true; d.close(); } }, confirmLabel);
    const no = h('button', { type: 'button', class: 'btn', autofocus: true, onclick: () => d.close() }, L.cancel);
    const d = dialog([h('p', {}, message)], [no, yes]);
    d.addEventListener('close', () => resolve(result));
  });
}

/** Replacement for prompt(): shows a link to copy by hand when the clipboard is not available. */
export function showText(L: DialogLabels, label: string, value: string) {
  const input = h('input', { type: 'text', readonly: true, class: 'link-out', 'aria-label': label });
  input.value = value;
  const d = dialog([h('p', {}, label), input], [h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, L.close)]);
  input.focus();
  input.select();
}
