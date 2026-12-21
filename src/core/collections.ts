// Practice-composed collections. A practice picks questionnaires and sends one link;
// everything lives in the URL fragment (never sent to any server) and, once opened,
// in the patient's browser only.
//
//   /c#t=<title>&f=<id>,<id>&to=<practice email>&lang=<de|en>

import { isLang, type Lang } from './types';

export interface Collection {
  /** Short content hash, stable for the same link. */
  id: string;
  title: string;
  forms: string[];
  recipient?: string;
  lang?: Lang;
}

export const COLLECTION_PATH = 'c';
export const MAX_TITLE = 120;
export const MAX_FORMS = 30;
const EMAIL = /^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$/;
const FORM_ID = /^[a-z0-9][a-z0-9-]*$/;

export const isEmail = (s: string) => EMAIL.test(s);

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
  const title = input.title.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE);
  const forms = [...new Set(input.forms)].filter((f) => FORM_ID.test(f)).slice(0, MAX_FORMS);
  const recipient = input.recipient?.trim() && isEmail(input.recipient.trim()) ? input.recipient.trim() : undefined;
  const lang = isLang(input.lang) ? input.lang : undefined;
  const c: Omit<Collection, 'id'> = { title, forms, ...(recipient ? { recipient } : {}), ...(lang ? { lang } : {}) };
  return { id: hash(JSON.stringify([title, forms, recipient ?? '', lang ?? ''])), ...c };
}

/** Fragment part of the link, without '#'. */
export function encodeCollection(c: Omit<Collection, 'id'>): string {
  const p = new URLSearchParams();
  if (c.title) p.set('t', c.title);
  p.set('f', c.forms.join(','));
  if (c.recipient) p.set('to', c.recipient);
  if (c.lang) p.set('lang', c.lang);
  // ',' and '@' are safe in a fragment; keep the link readable.
  return p.toString().replace(/%2C/g, ',').replace(/%40/g, '@');
}

/** Parses a link fragment ('#…' or '…'); undefined if it names no questionnaire. */
export function decodeCollection(fragment: string): Collection | undefined {
  const p = new URLSearchParams(fragment.replace(/^#/, ''));
  const forms = (p.get('f') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const c = makeCollection({
    title: p.get('t') ?? '',
    forms,
    recipient: p.get('to') ?? undefined,
    lang: (p.get('lang') ?? undefined) as Lang | undefined,
  });
  return c.forms.length ? c : undefined;
}

export function collectionLink(origin: string, c: Omit<Collection, 'id'>): string {
  return `${origin}/${COLLECTION_PATH}#${encodeCollection(c)}`;
}
