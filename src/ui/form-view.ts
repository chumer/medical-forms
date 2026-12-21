// Renders the questions of a questionnaire as form controls, one function per item type.
import { editionText as text, resolveOptions, whenHolds } from '../core/model';
import type { Answers, ChoiceItem, Condition, FormSpec, InfoItem, Item, Lang, NumberItem, Option, TableItem, TextItem } from '../core/types';
import { h, icon, nextId } from './dom';
import { dateInput, describe, errorLine, parseNumber, setError, type DateLabels } from './inputs';

export interface FormViewContext {
  form: FormSpec;
  /** Edition language: texts are shown in exactly this language. */
  lang: Lang;
  answers: Answers;
  onChange: (path: string, value: string) => void;
  /** App texts for the inputs' own messages, in the UI language. */
  messages: InputMessages;
}

export interface InputMessages {
  date: DateLabels;
  decimal: string;
  numberInvalid: string;
  numberMin: (min: string) => string;
  numberMax: (max: string) => string;
  /** Why a question is pale and cannot be answered: "entfällt bei „Liegt nicht vor“". */
  notNeeded: (answer: string) => string;
  answerFirst: (question: string) => string;
  dependsOnAnswer: string;
}

/** Longest label (in characters) of a choice that is shown as a facet of its group, see renderItem. */
const FACET_LABEL = 24;
/** Longest option description that still counts as short, see renderChoice. */
const SHORT_DESCRIPTION = 18;
/** Longest option label that fits a tile on a phone when several stand side by side ("Yes", "Nein", "10"). */
const TILE_LABEL = 6;

/** Render the questions of a form. Inputs write through ctx.onChange. */
export function renderItems(ctx: FormViewContext, items: Item[], prefix = ''): HTMLElement[] {
  const out: HTMLElement[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    // Consecutive labelled info items ("Frequency: …", "Severity: …") form one legend.
    if (item.type === 'info' && item.label) {
      const group: InfoItem[] = [];
      while (i < items.length && items[i].type === 'info' && items[i].label) group.push(items[i++] as InfoItem);
      i--;
      out.push(legend(ctx, group));
      continue;
    }
    const el = renderItem(ctx, item, prefix + item.id);
    if (item.when) {
      const when = item.when;
      const partner = 'any' in when ? undefined : partnerOf(item, when, items, prefix);
      const emptyInThisEdition = el.hidden;
      const update = partner
        ? inactiveWhenNotNeeded(ctx, el, when as Condition, partner)
        : (answers: Answers) => { el.hidden = emptyInThisEdition || !whenHolds(when, answers); };
      el.dataset.when = '';
      conditional.set(el, update);
      update(ctx.answers);
    }
    out.push(el);
  }
  return out;
}

/** What to do with a conditional item when the answers change (see renderItems). */
const conditional = new WeakMap<HTMLElement, (answers: Answers) => void>();

/** Bring conditional items up to date after an answer changed. */
export function applyConditions(root: ParentNode, answers: Answers) {
  for (const el of root.querySelectorAll<HTMLElement>('[data-when]')) conditional.get(el)?.(answers);
}

/** Items a person answers directly (as opposed to instructions, groups and tables). */
type Answerable = ChoiceItem | TextItem | NumberItem | Extract<Item, { type: 'date' }>;
const isAnswerable = (item: Item): item is Answerable => ['choice', 'text', 'number', 'date'].includes(item.type);

/**
 * The question next to `item`, in the same group, that decides whether `item` applies: the
 * "Frequency" above a "Severity", the box "No walking" after "___ days per week".
 */
function partnerOf(item: Item, when: Condition, siblings: Item[], prefix: string): Answerable | undefined {
  if (!isAnswerable(item)) return undefined;
  return siblings.filter(isAnswerable).find((sibling) => sibling !== item && prefix + sibling.id === when.field);
}

/**
 * A question that depends on the one next to it is never hidden: it keeps its place, pale and
 * not selectable, and says why ("entfällt bei „Liegt nicht vor“"). So answering its partner does
 * not make anything appear or move. Questions that depend on something further away still
 * appear only when they apply.
 */
function inactiveWhenNotNeeded(ctx: FormViewContext, el: HTMLElement, when: Condition, partner: Answerable) {
  const { lang, messages: M } = ctx;
  const why = h('span', { class: 'why', id: nextId('w') });
  // The reason follows the question's label; a question without one gets it as a line of its own.
  const label = el.querySelector('.q-label');
  if (label) label.append(why);
  else el.prepend(why);
  const controls = () => (el instanceof HTMLFieldSetElement ? [el] : [...el.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea')]);
  const reason = (answers: Answers) => {
    const given = answers[when.field] ?? '';
    if (!given) return text(partner.label, lang) ? M.answerFirst(text(partner.label, lang)) : M.dependsOnAnswer;
    if (partner.type !== 'choice') return M.notNeeded(given);
    const option = resolveOptions(ctx.form, partner).find((o) => o.value === given);
    return M.notNeeded(option ? text(option.description, lang) || text(option.label, lang) : given);
  };
  return (answers: Answers) => {
    const needed = whenHolds(when, answers);
    el.classList.toggle('inactive', !needed);
    for (const control of controls()) control.disabled = !needed;
    why.textContent = needed ? '' : reason(answers);
    if (needed) el.removeAttribute('aria-describedby');
    else el.setAttribute('aria-describedby', why.id);
  };
}

function legend(ctx: FormViewContext, items: InfoItem[]) {
  const rows = items.filter((it) => text(it.text, ctx.lang));
  return h('dl', { class: 'legend', hidden: rows.length === 0 },
    ...rows.map((it) => [h('dt', {}, text(it.label, ctx.lang)), h('dd', {}, text(it.text, ctx.lang))]));
}

function renderItem(ctx: FormViewContext, item: Item, path: string): HTMLElement {
  const { lang } = ctx;
  const help = text(item.help, lang) ? h('p', { class: 'help', id: nextId('h') }, text(item.help, lang)) : null;
  switch (item.type) {
    case 'info': {
      // Instructions may exist in only some editions; never fall back to another language.
      const t = text(item.text, lang);
      return h('div', { class: 'instructions', hidden: !t }, ...t.split(/\n{2,}/).map((p) => h('p', {}, p)));
    }
    case 'group': {
      // A group of short-labelled choices is one question with facets ("Frequency", "Severity");
      // otherwise it is a section whose children are questions of their own.
      const facets = item.items.every((c) => c.type === 'choice' && text(c.label, lang).length <= FACET_LABEL);
      return h('fieldset', { class: facets ? 'group facets' : 'group' },
        item.label ? h('legend', {}, text(item.label, lang)) : null, help, ...renderItems(ctx, item.items, path + '.'));
    }
    case 'choice':
      return renderChoice(ctx, item, path, help);
    case 'table':
      return renderTable(ctx, item, path, help);
    case 'text':
      return renderText(ctx, item, path, help);
    case 'number':
      return renderNumber(ctx, item, path, help);
    case 'date': {
      const labelId = nextId('q');
      const date = dateInput(ctx.messages.date, ctx.answers[path] ?? '', (iso) => ctx.onChange(path, iso), labelId);
      return h('div', { class: 'question', 'data-path': path }, h('div', { class: 'q-label', id: labelId }, text(item.label, lang)), help, date.el);
    }
  }
}

function renderText(ctx: FormViewContext, item: TextItem, path: string, help: HTMLElement | null) {
  const { lang } = ctx;
  const id = nextId('f');
  const attrs = {
    id, name: path, placeholder: text(item.placeholder, lang) || undefined,
    oninput: (e: Event) => ctx.onChange(path, (e.target as HTMLInputElement).value),
  };
  const input = item.multiline ? h('textarea', { ...attrs, rows: 4 }) : h('input', { ...attrs, type: 'text' });
  input.value = ctx.answers[path] ?? '';
  if (help) describe(input, help.id);
  return h('div', { class: 'question', 'data-path': path },
    h('label', { for: id, class: 'q-label' }, text(item.label, lang)), help, input);
}

/**
 * A text field with our own check: <input type="number"> rejects "36,6" or "36.6" depending on the
 * browser's locale and reports errors in the browser's language. Only valid numbers are stored.
 */
function renderNumber(ctx: FormViewContext, item: NumberItem, path: string, help: HTMLElement | null) {
  const { lang, messages: M } = ctx;
  const id = nextId('f');
  const error = errorLine();
  const input = h('input', { id, name: path, type: 'text', inputmode: 'decimal', autocomplete: 'off' });
  input.value = ctx.answers[path] ?? '';
  if (help) describe(input, help.id);
  const format = (n: number) => String(n).replace('.', M.decimal);
  const problem = (raw: string): string => {
    if (!raw) return '';
    const n = parseNumber(raw);
    if (n === undefined) return M.numberInvalid;
    if (item.min !== undefined && n < item.min) return M.numberMin(format(item.min));
    if (item.max !== undefined && n > item.max) return M.numberMax(format(item.max));
    return '';
  };
  input.addEventListener('input', () => {
    const raw = input.value.trim();
    const message = problem(raw);
    setError(input, error, message);
    ctx.onChange(path, message ? '' : raw);
  });
  const unit = item.unit ? h('span', { class: 'unit' }, text(item.unit, lang)) : null;
  return h('div', { class: 'question', 'data-path': path },
    h('label', { for: id, class: 'q-label' }, text(item.label, lang)), help,
    h('div', { class: 'with-unit' }, input, unit), error);
}

function renderChoice(ctx: FormViewContext, item: ChoiceItem, path: string, help: HTMLElement | null) {
  const { lang } = ctx;
  const options = resolveOptions(ctx.form, item);
  const layout = item.layout ?? 'list';
  // scale: tiles show the label only; the chosen option's description is spelled out below.
  const scale = layout === 'scale';
  const described = options.some((o) => text(o.description, lang));
  // Short descriptions ("mild", "always") stay side by side on narrow screens.
  const short = described && options.every((o) => text(o.description, lang).length <= SHORT_DESCRIPTION);
  // Labels that are phrases ("Überhaupt nicht erschwert") do not fit side by side on a narrow screen.
  const wordy = !described && options.some((o) => text(o.label, lang).length > TILE_LABEL);
  const name = `${nextId('c')}-${path}`;
  // A single option is a box that is ticked or not; several options are a choice of one.
  const tick = options.length === 1;
  const classes = [
    'question', 'choice', `layout-${layout}`,
    described && !scale ? 'described' : '',
    short ? 'short' : '',
    wordy ? 'wordy' : '',
    options.length <= 3 ? 'few' : '',
    // A single option is a box to tick ("Don't know", one line of a checklist).
    tick ? 'tick' : '',
  ];
  const fieldset = h('fieldset', {
    class: classes.filter(Boolean).join(' '), 'data-path': path, 'data-answered': String(!!ctx.answers[path]),
  });
  const chosen = scale ? h('p', { class: 'opt-chosen', 'aria-live': 'polite' }) : null;
  const showChosen = (value: string) => {
    if (!chosen) return;
    const o = options.find((x) => x.value === value);
    chosen.textContent = o && text(o.description, lang) ? `${text(o.label, lang)}: ${text(o.description, lang)}` : '';
  };
  const setValue = (value: string) => {
    fieldset.dataset.answered = String(!!value);
    showChosen(value);
    ctx.onChange(path, value);
  };
  const option = (o: Option) => {
    const desc = text(o.description, lang);
    const input = h('input', {
      type: tick ? 'checkbox' : 'radio', name, value: o.value,
      // A tile of a scale shows only its number: what it stands for is part of its spoken name.
      'aria-label': scale && desc ? `${text(o.label, lang)}: ${desc}` : undefined,
      onchange: () => setValue(input.checked ? o.value : ''),
    });
    input.checked = ctx.answers[path] === o.value;
    // Tapping the selected answer again clears it; Delete/Backspace does the same from the keyboard.
    // (A box is unticked by the browser itself.)
    let wasChecked = false;
    const clear = () => { input.checked = false; setValue(''); };
    input.addEventListener('keydown', (e) => { if ((e.key === 'Delete' || e.key === 'Backspace') && input.checked) clear(); });
    return h('label', {
      class: 'option', title: scale && desc ? desc : undefined,
      onpointerdown: () => { wasChecked = input.checked; },
      onclick: (e: Event) => {
        if (!tick && wasChecked && e.target === input) { clear(); wasChecked = false; }
      },
    }, input,
      h('span', { class: 'mark' }, icon('check')),
      h('span', { class: 'opt-label' }, text(o.label, lang)),
      desc && !scale ? h('span', { class: 'opt-desc' }, desc) : null);
  };
  fieldset.append(
    ...[item.label ? h('legend', { class: 'q-label' }, text(item.label, lang)) : null, help].filter((x): x is HTMLElement => !!x),
    h('div', { class: 'options' }, ...options.map(option)),
    ...(chosen ? [chosen] : []));
  showChosen(ctx.answers[path] ?? '');
  return fieldset;
}

function renderTable(ctx: FormViewContext, item: TableItem, path: string, help: HTMLElement | null) {
  const { lang } = ctx;
  const colLabel = (c: TableItem['columns'][number]) => text(c.label, lang) + (c.unit ? ` (${text(c.unit, lang)})` : '');
  const head = h('tr', {},
    h('th', { scope: 'col' }, text(item.rowHeader, lang)),
    ...item.columns.map((c) => h('th', { scope: 'col' }, colLabel(c))));
  const body = item.rows.map((row) => {
    if ('heading' in row) {
      return h('tr', { class: 'heading' },
        h('th', { colspan: item.columns.length + 1, scope: 'rowgroup' }, text(row.heading, lang)));
    }
    const rowLabel = text(row.label, lang);
    return h('tr', {}, h('th', { scope: 'row' }, rowLabel), ...item.columns.map((c) => {
      const cellPath = `${path}.${row.id}.${c.id}`;
      const input = h('input', {
        type: 'text', inputmode: c.input === 'number' ? 'decimal' : undefined, name: cellPath,
        placeholder: text(c.placeholder, lang) || undefined, 'aria-label': `${rowLabel} – ${colLabel(c)}`,
        oninput: (e: Event) => ctx.onChange(cellPath, (e.target as HTMLInputElement).value),
      });
      input.value = ctx.answers[cellPath] ?? '';
      return h('td', { 'data-label': colLabel(c) }, input);
    }));
  });
  return h('div', { class: 'question table-q', 'data-path': path },
    item.label ? h('div', { class: 'q-label' }, text(item.label, lang)) : null, help,
    h('div', { class: 'table-wrap' }, h('table', {}, h('thead', {}, head), h('tbody', {}, ...body))));
}
