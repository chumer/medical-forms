// Turning answers into a PDF and handing it to the person. The app sends nothing itself and
// names no channel: the PDF goes to the practice the way the practice provides for health data.
import { appPath } from '../base';
import { answerExport, exportForm } from '../core/export';
import { editionFor } from '../core/model';
import type { FormSpec, Lang } from '../core/types';
import { answerDays, formatDate, formatDateLong, fullName, isoDay, todayIso } from '../core/values';
import { STRINGS, type Strings } from '../i18n';
import { canShareFiles, coverPdf, downloadFile, formPdf, mergePdfs, pdfFileName, preparePdfCode, shareFile, toFile, withAnswerData } from '../output';
import { profileHref } from '../paths';
import { answeredWhen, helpNote } from '../pdf/notes';
import { deleteAnswers, loadAnswers, loadProfile, markPdfCreated } from '../storage';
import { h, icon } from './dom';
import { formName, storedProgress } from './forms';
import { showText } from './inputs';
import { confirmed, link, statusLine, type PageContext } from './page';

/** Id of the section that holds the send buttons; `<path>#finish` leads to it (see showFinish). */
export const FINISH_ID = 'finish';
/** Height the bar at the bottom of a questionnaire covers, in px. */
export const BOTTOM_BAR_HEIGHT = 88;

/**
 * Bring the send box into view and mark it, so the button visibly does something even when the
 * box is already on screen (short questionnaires). The mark stays (a strong frame), so the
 * feedback does not depend on catching an animation; the pulse on top of it is only an extra
 * and starts once the box has arrived.
 */
export function showFinish() {
  const box = document.getElementById(FINISH_ID);
  if (!box) return;
  const r = box.getBoundingClientRect();
  const inView = r.top >= 0 && r.bottom <= window.innerHeight - BOTTOM_BAR_HEIGHT;
  if (!inView) box.scrollIntoView({ block: 'center' });
  box.classList.add('active');
  box.classList.remove('pulse');
  window.setTimeout(() => {
    void box.offsetWidth;   // restart the animation
    box.classList.add('pulse');
    box.querySelector<HTMLElement>('.actions .btn')?.focus({ preventScroll: true });
  }, inView ? 0 : 450);
}

/** "For Max Müller · 2 March 1975 · with assistance · Change" – personal details are entered once and reused. */
export function whoFor(ctx: PageContext) {
  const S = STRINGS[ctx.lang];
  const profile = loadProfile();
  const name = fullName(profile);
  const edit = profileHref(appPath());
  if (!name && !profile.birthdate) {
    return link(ctx, edit, { class: 'who who-empty' },
      icon('user'),
      h('span', {}, S.addDetails, h('span', { class: 'who-why' }, ` – ${S.addDetailsWhy}`)),
      icon('arrow'));
  }
  return h('div', { class: 'who' },
    icon('user'),
    h('span', {},
      `${S.fillingFor} `, h('strong', {}, name || '—'),
      profile.birthdate ? ` · ${formatDateLong(profile.birthdate, ctx.lang)}` : '',
      profile.helped ? ` · ${S.withHelp}` : ''),
    link(ctx, edit, { class: 'link' }, S.change));
}

/** Copies a link; shows it to copy by hand where the clipboard is not available. */
export function copyLinkButton(S: Strings, url: string, cls = 'btn ghost small') {
  // The label changes to "Link copied" for a moment; screen readers announce it.
  const label = h('span', { 'aria-live': 'polite' }, S.copyLink);
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); } catch { showText(S, S.copyByHand, url); return; }
    label.textContent = S.copied;
    setTimeout(() => { label.textContent = S.copyLink; }, 2000);
  };
  return h('button', { type: 'button', class: cls, onclick: copy }, icon('link'), label);
}

export interface SendOptions {
  /** What the PDF is called when it is shared. */
  title: string;
  /** The questionnaires the PDF contains; they are marked as "PDF created". */
  forms: FormSpec[];
  /**
   * Creates the PDF; undefined if nothing was filled in yet. `missing` collects the characters
   * that could not be written into the PDF.
   */
  make: (missing: Set<string>) => Promise<File | undefined>;
  /** The practice's words on how it wants the PDF back, from its link. */
  note?: string;
  /** Is creating the PDF the main action at this point (highlighted button)? Default: yes. */
  primary?: boolean;
  /** Called after a PDF was handed over. */
  onCreated?: () => void;
}

/**
 * The buttons that create the PDF and hand it over, with the notice to check it first.
 * Where the device has a share sheet for files (phones, tablets) it is offered next to the download.
 */
export function sendActions(S: Strings, o: SendOptions) {
  const status = statusLine();
  // Whoever sees these buttons will want a PDF: have the code for it ready.
  preparePdfCode();

  /**
   * A PDF that is made but could not be handed to the share sheet: some browsers open the sheet
   * only directly on a tap, and making the PDF can take too long for that. The next tap on
   * "share" hands it over at once. Forgotten as soon as anything on the page is changed.
   */
  let ready: File | undefined;
  const forget = () => { ready = undefined; };

  /** What became of the PDF: the message to show, and whether the person now has it. */
  interface Outcome { message: string; handed: boolean }

  /** Click handler: create the PDF, hand it over with `deliver` and report the outcome. */
  const run = (deliver: (file: File) => Promise<Outcome> | Outcome, reuse = false) => async () => {
    status.textContent = S.generating;
    try {
      const missing = new Set<string>();
      const file = (reuse && ready) || await o.make(missing);
      forget();
      if (!file) { status.textContent = S.nothingYet; return; }
      const outcome = await deliver(file);
      // Characters no embedded font can write are printed as "?"; say so instead of failing silently.
      const warning = missing.size ? S.missingChars([...missing].slice(0, 8).join(' ')) : '';
      status.textContent = [warning, outcome.message].filter(Boolean).join(' ');
      if (!outcome.handed) return;
      o.forms.forEach(markPdfCreated);
      o.onCreated?.();
    } catch (e) {
      console.error(e);
      status.textContent = S.pdfFailed;
    }
  };
  const download = (file: File): Outcome => { downloadFile(file); return { message: S.downloaded, handed: true }; };
  const share = async (file: File): Promise<Outcome> => {
    try {
      // Closing the share sheet without choosing anything is not an error and needs no message.
      return (await shareFile(file, o.title)) ? { message: S.shared, handed: true } : { message: '', handed: false };
    } catch (e) {
      if ((e as DOMException).name !== 'NotAllowedError') throw e;
      ready = file;
      for (const type of ['input', 'change']) document.addEventListener(type, forget, { once: true });
      return { message: S.shareAgain, handed: false };
    }
  };

  const canShare = canShareFiles();
  const main = (o.primary ?? true) ? 'btn primary' : 'btn';
  return h('div', {},
    // Shown wherever a PDF can be created: the site fills in forms, it does not vouch for the result.
    h('p', { class: 'notice check-pdf' }, S.checkPdf),
    h('div', { class: 'actions' },
      canShare ? h('button', { type: 'button', class: main, onclick: run(share, true) }, icon('share'), S.share) : null,
      h('button', { type: 'button', class: canShare ? 'btn' : main, onclick: run(download) }, icon('down'), S.download)),
    // How the PDF gets to the practice: in the practice's own words, or a general reminder.
    o.note
      ? h('p', { class: 'small practice-note' }, h('strong', {}, `${S.practiceNote}: `), o.note)
      : h('p', { class: 'muted small' }, S.handOver),
    status);
}

/**
 * "Am 20. Dezember 2026 als PDF erstellt. Erneut ausfüllen? Neu beginnen" – questionnaires are
 * often filled in again after some weeks. Stays hidden until a PDF with all started `forms` was
 * created; `refresh` reads the state again.
 */
export function pdfMade(ctx: PageContext, forms: FormSpec[]) {
  const S = STRINGS[ctx.lang];
  const el = h('p', { class: 'notice pdf-made' });
  const restart = () => {
    forms.forEach(deleteAnswers);
    ctx.go(appPath());
    window.scrollTo({ top: 0, behavior: 'instant' });
  };
  const several = forms.length > 1;
  const refresh = () => {
    const started = forms.map(loadAnswers).filter((stored) => !!stored);
    const made = started.length > 0 && started.every((stored) => stored.pdfAt);
    el.hidden = !made;
    if (!made) return;
    const latest = started.map((stored) => stored.pdfAt!).sort().at(-1)!;
    const changed = started.some((stored) => stored.updatedAt > stored.pdfAt!);
    el.replaceChildren(
      [S.pdfMade(formatDateLong(isoDay(new Date(latest)), ctx.lang)), changed ? S.pdfMadeChanged : '', S.restartQuestion].filter(Boolean).join(' '),
      ' ',
      h('button', {
        type: 'button', class: 'link',
        onclick: confirmed(S, several ? S.restartAllConfirm : S.restartConfirm, several ? S.restartAll : S.restart, restart),
      }, several ? S.restartAll : S.restart));
  };
  refresh();
  return { el, refresh };
}

/**
 * One PDF for several questionnaires: a cover page that lists them with their completeness and
 * the days they were answered, followed by every questionnaire that was started. Undefined if
 * none was started.
 */
export async function combinedPdf(lang: Lang, title: string, members: FormSpec[], missing: Set<string>): Promise<File | undefined> {
  const S = STRINGS[lang];
  const profile = loadProfile();
  const entries = members.map((form) => ({ form, stored: loadAnswers(form) }));
  const started = entries.filter((entry) => !!entry.stored);
  if (started.length === 0) return undefined;

  const name = fullName(profile);
  const help = helpNote(S, profile);
  const cover = await coverPdf({
    title,
    lines: [
      ...(name ? [`${S.coverName}: ${name}`] : []),
      ...(profile.birthdate ? [`${S.birthdate}: ${formatDate(profile.birthdate, lang)}`] : []),
      `${S.coverDate}: ${formatDate(todayIso(), lang)}`,
      ...(help ? [help] : []),
    ],
    heading: S.coverContents,
    rows: entries.map(({ form, stored }) => {
      const p = storedProgress(form, lang);
      return {
        name: formName(form),
        title: editionFor(form, lang).edition.title,
        state: stored && p ? `${S.coverAnswered(p.answered, p.total)} ${answeredWhen(lang, answerDays(stored))}` : S.coverNotFilled,
      };
    }),
    footer: [S.coverNote, S.pdfFooter],
  }, missing);
  const editions = started.map(({ form, stored }) => ({ form, stored: stored!, lang: editionFor(form, lang).lang }));
  const parts = await Promise.all(editions.map((e) => formPdf(e.form, e.lang, e.stored, profile, lang, missing)));
  const data = answerExport(profile, editions.map((e) => exportForm(e.form, e.lang, e.stored)));
  return toFile(await withAnswerData(await mergePdfs([cover, ...parts]), data), pdfFileName(title, profile));
}
