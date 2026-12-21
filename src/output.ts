// Creating, sharing and downloading result PDFs. Runs fully in the browser.
// pdf-lib is loaded on demand (dynamic imports) to keep the initial page small.
import regularFontUrl from 'dejavu-fonts-ttf/ttf/DejaVuSans.ttf?url';
import boldFontUrl from 'dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf?url';
import { templateFor } from './catalog';
import type { AnswerExport } from './core/export';
import { editionView, shownAnswers } from './core/model';
import type { FormSpec, Lang, Profile } from './core/types';
import { answerDays, todayIso } from './core/values';
import type { CoverData } from './pdf/cover';
import { pdfFooter } from './pdf/notes';
import { exportAll, type StoredAnswers } from './storage';

const fetchBytes = async (url: string) => new Uint8Array(await (await fetch(url)).arrayBuffer());

/** Fetched only when a name or answer needs characters beyond Western European. */
const fonts = { regular: () => fetchBytes(regularFontUrl), bold: () => fetchBytes(boldFontUrl) };

// ---------------------------------------------------------------- creating PDFs

/**
 * PDF of one form in one edition language: the original template with the
 * answers drawn on it if the edition has one, otherwise a generated report.
 * `stored`: the answers with the times they were given. `uiLang`: language of the footer line.
 * These are the pages only; the file a person receives also gets the answers as data (withAnswerData).
 * `missing` receives the characters that could not be written into the PDF.
 */
export async function formPdf(
  form: FormSpec, lang: Lang, stored: StoredAnswers, profile: Profile, uiLang: Lang, missing?: Set<string>,
): Promise<Uint8Array> {
  const [{ fillTemplate }, { generateReport }] = await Promise.all([import('./pdf/fill'), import('./pdf/report')]);
  // Answers of questions that are currently not shown (unmet condition) are left out.
  const view = editionView(form, lang);
  const answered = answerDays(stored);
  const ctx = { form: view, answers: shownAnswers(view, stored.answers), profile, lang, answered };
  const footer = pdfFooter(uiLang, answered, profile);
  const template = templateFor(form, lang);
  if (!template) return generateReport(ctx, [footer], fonts, missing);
  const attribution = form.editions[lang]!.attribution;
  return fillTemplate(await fetchBytes(template.url), template.map, ctx, { footer: [attribution, footer], fonts, missing });
}

/**
 * The finished PDF with the answers embedded as data, so a practice can read them without
 * typing them off (see pdf/data.ts and the page /read).
 */
export async function withAnswerData(pdf: Uint8Array, data: AnswerExport): Promise<Uint8Array> {
  return (await import('./pdf/data')).attachAnswers(pdf, data);
}

/**
 * The data embedded by withAnswerData; undefined if the file has none. Fails only when the
 * program part for it cannot be loaded (connection lost).
 */
export async function readAnswerData(pdf: Uint8Array): Promise<AnswerExport | undefined> {
  return (await import('./pdf/data')).readAnswers(pdf);
}

/**
 * Loads the program parts for PDFs ahead of their use, a moment after a page that will need
 * them has opened. Someone who answers over days and creates the PDF at the end then has them
 * already: also when the connection is gone by then, or the site was updated in between and
 * the parts this page would ask for no longer exist.
 */
export function preparePdfCode() {
  setTimeout(() => {
    for (const part of [import('./pdf/fill'), import('./pdf/report'), import('./pdf/cover'), import('./pdf/data')]) part.catch(() => undefined);
  }, 1500);
}

/** Cover page of a combined PDF (see pdf/cover.ts). */
export async function coverPdf(data: CoverData, missing?: Set<string>) {
  return (await import('./pdf/cover')).coverPage(data, fonts, missing);
}

export async function mergePdfs(parts: Uint8Array[]) {
  return (await import('./pdf/fill')).mergePdfs(parts);
}

/**
 * "Beispiel_Anna_2026-12-19_PHQ-9.pdf": family name first, then the date, so a practice's folder
 * sorts by patient and time. Letters of any script are kept (Łukasz, Иван).
 */
export function pdfFileName(title: string, profile: Profile) {
  return [fileSlug(profile.lastName), fileSlug(profile.firstName), todayIso(), fileSlug(title).slice(0, 60)].filter(Boolean).join('_') + '.pdf';
}

/** A text as part of a file name: letters and digits, everything else becomes a hyphen. */
export const fileSlug = (text: string | undefined) => (text ?? '').normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');

export function toFile(bytes: Uint8Array, name: string) {
  return new File([bytes.slice().buffer as ArrayBuffer], name, { type: 'application/pdf' });
}

// ---------------------------------------------------------------- handing a PDF over

/** Can the device's share sheet take a PDF (phones, tablets, some desktop browsers)? */
export function canShareFiles(): boolean {
  try {
    return typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [new File([new Uint8Array(1)], 'x.pdf', { type: 'application/pdf' })] });
  } catch {
    return false;
  }
}

/** Hands the file to the device's share sheet. False if the person closed it without sharing. */
export async function shareFile(file: File, title: string): Promise<boolean> {
  try {
    await navigator.share({ files: [file], title });
    return true;
  } catch (e) {
    if ((e as DOMException).name !== 'AbortError') throw e;
    return false;
  }
}

export function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Everything the app stored on this device as one file, to keep or to move to another browser. */
export function downloadBackup() {
  downloadFile(new File([exportAll()], 'medicalforms-backup.json', { type: 'application/json' }));
}

/** A mailto: link with a subject, for writing to the operator of the site. */
export function mailtoHref(to: string, subject: string) {
  return `mailto:${encodeURIComponent(to).replace(/%40/g, '@')}?subject=${encodeURIComponent(subject)}`;
}
