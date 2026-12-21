// Local-only persistence in the browser's localStorage. Nothing here ever leaves the device.
import type { Collection } from './core/collections';
import { isLang, type Answers, type FormSpec, type Lang, type Profile } from './core/types';

/** Every key of this app starts with this; backup, restore and "delete all" go by it. */
const PREFIX = 'mf:v1:';
const KEYS = {
  profile: `${PREFIX}profile`,
  lang: `${PREFIX}lang`,
  collections: `${PREFIX}collections`,
  composeDraft: `${PREFIX}compose`,
  /** Answers are kept per form version: a new version starts empty, the old answers stay. */
  answers: (form: Pick<FormSpec, 'id' | 'version'>) => `${PREFIX}answers:${form.id}@${form.version}`,
};

export interface StoredAnswers {
  answers: Answers;
  /** ISO time of the first answer; entries stored before this was recorded lack it. */
  startedAt?: string;
  /** ISO time of the latest change. */
  updatedAt: string;
  /** ISO time a PDF with these answers was last created. */
  pdfAt?: string;
}

function read<T>(key: string): T | undefined {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
}

function write(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
}

// ---------------------------------------------------------------- answers

export function loadAnswers(form: FormSpec): StoredAnswers | undefined {
  return read<StoredAnswers>(KEYS.answers(form));
}

/** Stores the non-empty answers; a questionnaire without any is forgotten. */
export function saveAnswers(form: FormSpec, answers: Answers): StoredAnswers {
  const clean = Object.fromEntries(Object.entries(answers).filter(([, v]) => v !== ''));
  const before = loadAnswers(form);
  const now = new Date().toISOString();
  const stored: StoredAnswers = { ...before, answers: clean, startedAt: before ? before.startedAt : now, updatedAt: now };
  if (Object.keys(clean).length === 0) deleteAnswers(form);
  else write(KEYS.answers(form), stored);
  return stored;
}

/** Remembers that a PDF with the stored answers was created now. */
export function markPdfCreated(form: FormSpec) {
  const stored = loadAnswers(form);
  if (stored) write(KEYS.answers(form), { ...stored, pdfAt: new Date().toISOString() });
}

export function deleteAnswers(form: FormSpec) {
  localStorage.removeItem(KEYS.answers(form));
}

// ---------------------------------------------------------------- personal details and language

export function loadProfile(): Profile {
  return read<Profile>(KEYS.profile) ?? {};
}

export function saveProfile(profile: Profile) {
  write(KEYS.profile, profile);
}

/** The chosen language; before any choice, the browser's language decides. */
export function loadLang(): Lang {
  const stored = read<unknown>(KEYS.lang);
  if (isLang(stored)) return stored;
  return navigator.language.toLowerCase().startsWith('de') ? 'de' : 'en';
}

export function saveLang(lang: Lang) {
  write(KEYS.lang, lang);
}

// ---------------------------------------------------------------- collections from practices

/** Collections received via a practice link, newest first. */
export function loadCollections(): Collection[] {
  return read<Collection[]>(KEYS.collections) ?? [];
}

export function saveCollection(collection: Collection) {
  write(KEYS.collections, [collection, ...loadCollections().filter((c) => c.id !== collection.id)]);
}

export function deleteCollection(id: string) {
  write(KEYS.collections, loadCollections().filter((c) => c.id !== id));
}

/** The practice's last composition, so the link can be adjusted later. */
export function loadComposeDraft(): Omit<Collection, 'id'> | undefined {
  return read<Omit<Collection, 'id'>>(KEYS.composeDraft);
}

export function saveComposeDraft(draft: Omit<Collection, 'id'>) {
  write(KEYS.composeDraft, draft);
}

// ---------------------------------------------------------------- everything at once

export function deleteAll() {
  for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX)) localStorage.removeItem(key);
}

/** Backup of everything this app stored, as a JSON document. */
export function exportAll(): string {
  const data: Record<string, unknown> = {};
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(PREFIX)) data[key] = read(key);
  }
  return JSON.stringify({ format: 'medicalforms-backup', version: 1, data }, null, 2);
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown) => typeof value === 'string';
const textOrAbsent = (value: unknown) => value === undefined || isText(value);
const isCollectionDraft = (value: unknown) => isRecord(value) && isText(value.title)
  && Array.isArray(value.forms) && value.forms.every(isText) && textOrAbsent(value.note) && textOrAbsent(value.lang);

/** Whether a backup entry is one of ours and has the form the app expects when it reads it. */
function isBackupEntry(key: string, value: unknown): boolean {
  if (key === KEYS.profile) return isRecord(value) && Object.values(value).every((v) => isText(v) || typeof v === 'boolean');
  if (key === KEYS.lang) return isLang(value);
  if (key === KEYS.collections) return Array.isArray(value) && value.every((c) => isCollectionDraft(c) && isText(c.id));
  if (key === KEYS.composeDraft) return isCollectionDraft(value);
  if (key.startsWith(`${PREFIX}answers:`)) {
    return isRecord(value) && isRecord(value.answers) && Object.values(value.answers).every(isText)
      && isText(value.updatedAt) && textOrAbsent(value.startedAt) && textOrAbsent(value.pdfAt);
  }
  return false;
}

/** Restores a backup. The file is checked as a whole first: a file that is not ours changes nothing. */
export function importAll(json: string) {
  const parsed: unknown = JSON.parse(json);
  if (!isRecord(parsed) || parsed.format !== 'medicalforms-backup' || !isRecord(parsed.data)) throw new Error('not a backup file');
  const entries = Object.entries(parsed.data);
  if (!entries.every(([key, value]) => isBackupEntry(key, value))) throw new Error('not a backup file');
  for (const [key, value] of entries) write(key, value);
}

/**
 * Safari deletes what a site stored by script once the site was not used (no tap or click) on
 * seven days of browser use (WebKit's tracking prevention). Other browsers on iPhone and iPad
 * are usually built on the same engine and are treated alike here, as a precaution. A page
 * opened from the home screen counts its own days. Browsers elsewhere only evict data when the
 * device runs out of space.
 */
export function deletesUnusedStorage(): boolean {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const safari = /Safari\//.test(ua) && !/Chrome|Chromium|Edg\/|OPR\/|Android/.test(ua);
  const fromHomeScreen = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  return (ios || safari) && !fromHomeScreen;
}

/** Ask the browser not to evict our storage (best effort). */
export async function requestPersistence() {
  try {
    if (navigator.storage?.persisted && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    /* not supported */
  }
}
