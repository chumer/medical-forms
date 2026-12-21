// For practices: the answers of a received PDF as a table, to copy or to save for Excel. The PDF
// carries them as an embedded file (see core/export.ts); it is read here, in the browser, and
// goes nowhere. The table repeats what the PDF shows – nothing is added up or judged.
import { exportTable, printedValue, TABLE_DATES, TABLE_NUMBERS, tabSeparated, type AnswerExport, type ExportedForm } from '../../core/export';
import type { Lang } from '../../core/types';
import { formatDate, fullName } from '../../core/values';
import { xlsxFile } from '../../core/xlsx';
import { STRINGS, type Strings } from '../../i18n';
import { downloadFile, preparePdfCode, readAnswerData } from '../../output';
import { PATHS } from '../../paths';
import { answeredWhen, helpNote } from '../../pdf/notes';
import { h, icon } from '../dom';
import { feedbackNote } from '../forms';
import { showText } from '../inputs';
import { pageHead, statusLine, type PageContext } from '../page';

export function readPage(ctx: PageContext): HTMLElement {
  const { lang } = ctx;
  const S = STRINGS[lang];
  const status = statusLine();
  const results = h('div', {});
  let loaded: AnswerExport[] = [];

  const table = () => exportTable(loaded, S.readColumns);
  // A workbook and not a text file (CSV): see core/xlsx.ts.
  const saveWorkbook = () => downloadFile(new File(
    [xlsxFile(table(), { name: S.readSheet, dates: TABLE_DATES, numbers: TABLE_NUMBERS }).buffer as ArrayBuffer], S.readExcelFile,
    { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const copyLabel = h('span', { 'aria-live': 'polite' }, S.readCopy);
  const copy = async () => {
    const text = tabSeparated(table());
    try { await navigator.clipboard.writeText(text); } catch { showText(S, S.readCopy, text); return; }
    copyLabel.textContent = S.readCopied;
    setTimeout(() => { copyLabel.textContent = S.readCopy; }, 2000);
  };
  const tools = h('div', { class: 'actions', hidden: true },
    h('button', { type: 'button', class: 'btn', onclick: saveWorkbook }, icon('down'), S.readExcel),
    h('button', { type: 'button', class: 'btn', onclick: copy }, copyLabel));

  const read = async (files: File[]) => {
    if (files.length === 0) return;
    status.textContent = S.readReading;
    loaded = [];
    const sections: HTMLElement[] = [];
    const unreadable: string[] = [];
    for (const file of files) {
      try {
        // Any file may be handed in; one that is no PDF of ours simply has no answers for us.
        const data = await readAnswerData(new Uint8Array(await file.arrayBuffer()));
        if (!data) { unreadable.push(S.readNone(file.name)); continue; }
        sections.push(fileSection(lang, file.name, data));
        loaded.push(data);
      } catch {
        // The browser could not hand over the file, or the page could not load what it needs:
        // say so instead of waiting for ever.
        unreadable.push(S.readFailed(file.name));
      }
    }
    results.replaceChildren(...(loaded.length ? [h('p', { class: 'notice' }, S.readNote)] : []), ...sections);
    tools.hidden = loaded.length === 0;
    status.textContent = unreadable.join(' ');
  };

  const input = h('input', {
    type: 'file', accept: 'application/pdf,.pdf', multiple: true, hidden: true,
    // Emptied only after reading (a browser may withdraw the files with the choice), and
    // emptied at all so that the same file can be chosen again.
    onchange: async () => { await read([...(input.files ?? [])]); input.value = ''; },
  });
  preparePdfCode();
  const page = h('main', {},
    pageHead(ctx, { back: { href: PATHS.home, label: S.home }, title: S.readHeading, sub: S.readLead }),
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn primary', onclick: () => input.click() }, S.readChoose),
      h('span', { class: 'muted small drop-hint' }, S.readDrop)),
    input,
    status,
    tools,
    results,
    feedbackNote(S, S.feedbackPractice));
  page.addEventListener('dragover', (e) => e.preventDefault());
  page.addEventListener('drop', (e) => {
    e.preventDefault();
    void read([...((e as DragEvent).dataTransfer?.files ?? [])]);
  });
  return page;
}

/** Everything one PDF holds: who it is from, and a table per questionnaire. */
function fileSection(lang: Lang, fileName: string, data: AnswerExport) {
  const S = STRINGS[lang];
  const name = fullName(data.person);
  const facts = [
    name ? fileName : '',
    data.person.birthdate ? `${S.birthdate}: ${formatDate(data.person.birthdate, lang)}` : '',
    S.pdfCreated(formatDate(data.created, lang)),
    helpNote(S, data),
  ];
  return h('section', { class: 'read-file' },
    h('h2', {}, name || fileName),
    h('p', { class: 'muted small' }, facts.filter(Boolean).join(' · ')),
    ...data.forms.map((form) => formTable(lang, S, form)));
}

function formTable(lang: Lang, S: Strings, form: ExportedForm) {
  const C = S.readColumns;
  const language = (S.langNames as Record<string, string>)[form.lang] ?? form.lang;
  return [
    h('h3', {}, form.name),
    h('p', { class: 'muted small' }, [form.title, language, S.readAnswered(answeredWhen(lang, form.answered))].join(' · ')),
    h('div', { class: 'table-wrap' },
      h('table', { class: 'read-table' },
        h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, C.question), h('th', { scope: 'col' }, C.answer), h('th', { scope: 'col' }, C.value))),
        h('tbody', {}, ...form.answers.map((a) => h('tr', {},
          h('td', {}, a.question),
          a.answer ? h('td', {}, a.answer) : h('td', { class: 'muted' }, S.readNoAnswer),
          h('td', {}, printedValue(a))))))),
  ];
}
