// Turning answers into a PDF and handing it to the person to send. Nothing is sent by the app itself.
import { appPath } from '../base';
import { editionFor } from '../core/model';
import type { FormSpec, Lang } from '../core/types';
import { formatDate, formatDateLong, fullName, todayIso } from '../core/values';
import { STRINGS, type Strings } from '../i18n';
import { canShareFiles, coverPdf, downloadFile, formPdf, mailtoHref, mergePdfs, pdfFileName, shareFile, toFile } from '../output';
import { profileHref } from '../paths';
import { loadAnswers, loadProfile, saveProfile } from '../storage';
import { h, icon } from './dom';
import { formName, isStarted, storedProgress } from './forms';
import { showText } from './inputs';
import { link, statusLine, type PageContext } from './page';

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

/** "For Max Müller · 2 March 1975 · Change" – personal details are entered once and reused. */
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
      profile.birthdate ? ` · ${formatDateLong(profile.birthdate, ctx.lang)}` : ''),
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
  /** What is sent, for the subject and text of the email. */
  title: string;
  /**
   * Creates the PDF; undefined if nothing was filled in yet. `missing` collects the characters
   * that could not be written into the PDF.
   */
  make: (missing: Set<string>) => Promise<File | undefined>;
  /** Practice address from a collection link; overrides the one in "My details". */
  recipient?: string;
  /** Is sending the main action at this point (highlighted button)? Default: yes. */
  primary?: boolean;
}

/**
 * The buttons that create the PDF and hand it over, with the notice to check it first.
 * Phones and tablets: one tap opens the share sheet. Computers: download, then open an email.
 */
export function sendActions(S: Strings, o: SendOptions) {
  const status = statusLine();
  const mainButton = (o.primary ?? true) ? 'btn primary' : 'btn';
  // Read when needed: the address and the name may have been entered in the meantime.
  const email = () => {
    const profile = loadProfile();
    return { to: o.recipient ?? profile.recipient, subject: S.emailSubject(o.title), body: S.emailBody(o.title, fullName(profile)) };
  };

  /** Click handler: create the PDF, hand it over with `deliver` and report the outcome. */
  const run = (deliver: (file: File) => Promise<string> | string) => async () => {
    status.textContent = S.generating;
    try {
      const missing = new Set<string>();
      const file = await o.make(missing);
      if (!file) { status.textContent = S.nothingYet; return; }
      const outcome = await deliver(file);
      // Characters no embedded font can write are printed as "?"; say so instead of failing silently.
      const warning = missing.size ? S.missingChars([...missing].slice(0, 8).join(' ')) : '';
      status.textContent = [warning, outcome].filter(Boolean).join(' ');
    } catch (e) {
      console.error(e);
      status.textContent = S.pdfFailed;
    }
  };
  const download = (file: File) => { downloadFile(file); return S.downloaded; };
  const share = async (file: File) => {
    const { subject, body } = email();
    return (await shareFile(file, subject, body)) ? S.shared : '';
  };

  const head = [
    sendTo(S, o.recipient),
    // Shown wherever a PDF can be created: the site fills in forms, it does not vouch for the result.
    h('p', { class: 'notice check-pdf' }, S.checkPdf),
  ];

  if (canShareFiles()) {
    // Phones and tablets: one tap hands the PDF to the mail app.
    return h('div', {}, ...head,
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: mainButton, onclick: run(share) }, icon('share'), S.share),
        h('button', { type: 'button', class: 'btn', onclick: run(download) }, icon('down'), S.download)),
      h('p', { class: 'muted small' }, S.shareHelp),
      status);
  }
  // Computers without a share menu: two numbered steps, because the PDF has to be attached by hand.
  const step = (n: number) => h('span', { class: 'step' }, String(n));
  const openEmail = h('a', {
    class: 'btn', href: 'mailto:',
    onclick: (e: Event) => {
      const { to: address, subject, body } = email();
      (e.currentTarget as HTMLAnchorElement).href = mailtoHref(address, subject, body);
    },
  }, step(2), S.email);
  return h('div', {}, ...head,
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: mainButton, onclick: run(download) }, step(1), S.download),
      openEmail),
    h('p', { class: 'muted small' }, S.attachHint),
    status);
}

/**
 * "Send to: praxis@example.org" – the address a practice put into its link. The app cannot send
 * anything itself; the address only prefills the email. One that came with a single link (not a
 * collection) is remembered for later questionnaires, so it can be removed here.
 */
function sendTo(S: Strings, fromCollection: string | undefined) {
  const to = fromCollection ?? loadProfile().recipient;
  if (!to) return null;
  const line = h('p', { class: 'muted small' }, `${S.sendTo}: `, h('strong', {}, to));
  if (!fromCollection) {
    const remove = () => { saveProfile({ ...loadProfile(), recipient: undefined }); line.remove(); };
    line.append(' · ', h('button', { type: 'button', class: 'link', onclick: remove }, S.sendToRemove));
  }
  return line;
}

/**
 * One PDF for several questionnaires: a cover page that lists them with their completeness,
 * followed by every questionnaire that was started. Undefined if none was started.
 */
export async function combinedPdf(lang: Lang, title: string, members: FormSpec[], missing: Set<string>): Promise<File | undefined> {
  const S = STRINGS[lang];
  const profile = loadProfile();
  const started = members.filter(isStarted);
  if (started.length === 0) return undefined;

  const name = fullName(profile);
  const cover = await coverPdf({
    title,
    lines: [
      ...(name ? [`${S.coverName}: ${name}`] : []),
      ...(profile.birthdate ? [`${S.birthdate}: ${formatDate(profile.birthdate, lang)}`] : []),
      `${S.coverDate}: ${formatDate(todayIso(), lang)}`,
    ],
    heading: S.coverContents,
    rows: members.map((form) => {
      const p = storedProgress(form, lang);
      return {
        name: formName(form),
        title: editionFor(form, lang).edition.title,
        state: p ? S.coverAnswered(p.answered, p.total) : S.coverNotFilled,
      };
    }),
    footer: [S.coverNote, S.pdfFooter],
  }, missing);
  const parts = await Promise.all(started.map((form) =>
    formPdf(form, editionFor(form, lang).lang, loadAnswers(form)!.answers, profile, S.pdfFooter, missing)));
  return toFile(await mergePdfs([cover, ...parts]), pdfFileName(title, profile));
}
