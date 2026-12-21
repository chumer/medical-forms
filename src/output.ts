// Creating, sharing and downloading result PDFs. Runs fully in the browser.
// pdf-lib is loaded on demand (dynamic imports) to keep the initial page small.
import regularFontUrl from 'dejavu-fonts-ttf/ttf/DejaVuSans.ttf?url';
import boldFontUrl from 'dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf?url';
import { templateFor } from './catalog';
import { editionView, shownAnswers } from './core/model';
import type { Answers, FormSpec, Lang, Profile } from './core/types';
import { todayIso } from './core/values';
import type { CoverData } from './pdf/cover';

const fetchBytes = async (url: string) => new Uint8Array(await (await fetch(url)).arrayBuffer());

/** Fetched only when a name or answer needs characters beyond Western European. */
const fonts = { regular: () => fetchBytes(regularFontUrl), bold: () => fetchBytes(boldFontUrl) };

// ---------------------------------------------------------------- creating PDFs

/**
 * PDF of one form in one edition language: the original template with the
 * answers drawn on it if the edition has one, otherwise a generated report.
 * `missing` receives the characters that could not be written into the PDF.
 */
export async function formPdf(
  form: FormSpec, lang: Lang, answers: Answers, profile: Profile, footer: string, missing?: Set<string>,
): Promise<Uint8Array> {
  const [{ fillTemplate }, { generateReport }] = await Promise.all([import('./pdf/fill'), import('./pdf/report')]);
  // Answers of questions that are currently not shown (unmet condition) are left out.
  const view = editionView(form, lang);
  const ctx = { form: view, answers: shownAnswers(view, answers), profile, lang, date: todayIso() };
  const template = templateFor(form, lang);
  if (!template) return generateReport(ctx, [footer], fonts, missing);
  const attribution = form.editions[lang]!.attribution;
  return fillTemplate(await fetchBytes(template.url), template.map, ctx, { footer: [attribution, footer], fonts, missing });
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
  const slug = (s: string | undefined) => (s ?? '').normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  return [slug(profile.lastName), slug(profile.firstName), todayIso(), slug(title).slice(0, 60)].filter(Boolean).join('_') + '.pdf';
}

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
export async function shareFile(file: File, title: string, text?: string): Promise<boolean> {
  try {
    await navigator.share({ files: [file], title, ...(text ? { text } : {}) });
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

/** A mailto: link. An attachment cannot be passed this way; the person attaches the PDF. */
export function mailtoHref(to: string | undefined, subject: string, body: string) {
  const query = `subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return `mailto:${encodeURIComponent(to ?? '').replace(/%40/g, '@')}?${query}`;
}
