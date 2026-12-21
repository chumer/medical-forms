// Practice-composed collections. A practice picks questionnaires and sends one link;
// everything lives in the URL fragment (never sent to any server) and, once opened,
// in the patient's browser only.
//
//   /c#t=<title>&f=<id>,<id>&n=<note on how to return the PDF>&lang=<de|en>
//
// Earlier links carried the practice's email address (to=…); it is ignored.

import { isLang, type Lang } from './types';

export interface Collection {
  /** Short content hash, stable for the same link. */
  id: string;
  title: string;
  forms: string[];
  /** The practice's words on how it wants the PDF back ("upload it to our patient portal"). */
  note?: string;
  lang?: Lang;
}

export const COLLECTION_PATH = 'c';
export const MAX_TITLE = 120;
export const MAX_NOTE = 200;
export const MAX_FORMS = 30;
const FORM_ID = /^[a-z0-9][a-z0-9-]*$/;

/** FNV-1a 32 bit, base36. Not security relevant; only to deduplicate the same link. */
function hash(s: string): string {
  let x = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    x ^= s.charCodeAt(i);
    x = Math.imul(x, 0x01000193) >>> 0;
  }
  return x.toString(36);
}

export function makeCollection(input: Omit<Collection, 'id'>): Collection {
  const oneLine = (text: string | undefined, max: number) => (text ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  const title = oneLine(input.title, MAX_TITLE);
  const forms = [...new Set(input.forms)].filter((f) => FORM_ID.test(f)).slice(0, MAX_FORMS);
  const note = oneLine(input.note, MAX_NOTE) || undefined;
  const lang = isLang(input.lang) ? input.lang : undefined;
  const c: Omit<Collection, 'id'> = { title, forms, ...(note ? { note } : {}), ...(lang ? { lang } : {}) };
  return { id: hash(JSON.stringify([title, forms, note ?? '', lang ?? ''])), ...c };
}

/** Fragment part of the link, without '#'. */
export function encodeCollection(c: Omit<Collection, 'id'>): string {
  const p = new URLSearchParams();
  if (c.title) p.set('t', c.title);
  p.set('f', c.forms.join(','));
  if (c.note) p.set('n', c.note);
  if (c.lang) p.set('lang', c.lang);
  // ',' is safe in a fragment; keep the link readable.
  return p.toString().replace(/%2C/g, ',');
}

/** Parses a link fragment ('#…' or '…'); undefined if it names no questionnaire. */
export function decodeCollection(fragment: string): Collection | undefined {
  const p = new URLSearchParams(fragment.replace(/^#/, ''));
  const forms = (p.get('f') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const c = makeCollection({
    title: p.get('t') ?? '',
    forms,
    note: p.get('n') ?? undefined,
    lang: (p.get('lang') ?? undefined) as Lang | undefined,
  });
  return c.forms.length ? c : undefined;
}

export function collectionLink(origin: string, c: Omit<Collection, 'id'>): string {
  return `${origin}/${COLLECTION_PATH}#${encodeCollection(c)}`;
}
