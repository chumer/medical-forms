import Ajv from 'ajv';
import bundleSchema from '../../schema/bundle.schema.json';
import formSchema from '../../schema/form.schema.json';
import mapSchema from '../../schema/template-map.schema.json';
import { editionView, fields, formLangs, isPublishable, optionScore, type Field } from './model';
import type { BundleSpec, Edition, FormSpec, I18n, Item, Lang, Option, TemplateMap } from './types';

/** Top-level paths used by the app itself; forms and bundles cannot use them. */
export const RESERVED_IDS = new Set([
  // pages of the app
  'me', 'c', 'compose', 'read', 'about', 'info', 'impressum', 'datenschutz',
  // kept free for later use
  'privacy', 'imprint', 'legal', 'help', 'settings', 'collections', 'forms', 'form', 'bundles', 'bundle',
  'new', 'edit', 'submit', 'f', 'b', 'de', 'en', 'index', 'admin', 'sources', 'assets', 'api', 'static', 'schema',
]);
/** Map keys that take their value from the profile or the date instead of an answer (see valueFor). */
const META_KEYS = new Set(['meta.name', 'meta.firstName', 'meta.lastName', 'meta.birthdate', 'meta.date', 'meta.stamp']);

export interface EditionFiles {
  /** Plain text of the official source (PDF/HTML text or transcription). */
  sourceText?: string;
  map?: unknown;
  pageSizes?: [number, number][];
  /** Files referenced by the edition that do not exist. */
  missing?: string[];
}

export interface CatalogEntry {
  /** Directory name; must equal spec.id. */
  dir: string;
  spec: unknown;
  editions: Partial<Record<string, EditionFiles>>;
}

export interface CatalogInput {
  forms: CatalogEntry[];
  bundles: { file: string; spec: unknown }[];
}

export interface ValidationResult {
  errors: string[];
  warnings: string[];
  /** Editions that are not cleared for publishing (excluded from production builds). */
  unpublished: string[];
}

/** Whitespace-insensitive comparison key; keeps every other character (quotes, dashes) significant. */
export function normalizeWording(s: string): string {
  return s.normalize('NFKC').replace(/\u00ad/g, '').replace(/\s+/g, '');
}

/**
 * Source text variants used for the verbatim check: as is, and with line-break hyphenation
 * joined ("Über-⏎haupt" → "Überhaupt"; only between lower-case letters, so "Post-⏎COVID" stays).
 */
export function wordingHaystacks(sourceText: string): string[] {
  const joined = sourceText.replace(/(\p{Ll})-\s+(?=\p{Ll})/gu, '$1');
  return [...new Set([normalizeWording(sourceText), normalizeWording(joined)])];
}

export function validateCatalog(input: CatalogInput): ValidationResult {
  const ajv = new Ajv({ allErrors: true, strict: false });
  const checkForm = ajv.compile(formSchema);
  const checkMap = ajv.compile(mapSchema);
  const checkBundle = ajv.compile(bundleSchema);
  const errors: string[] = [];
  const warnings: string[] = [];
  const unpublished: string[] = [];
  const owners = new Map<string, string>();

  const claim = (id: string, owner: string) => {
    if (RESERVED_IDS.has(id)) errors.push(`${owner}: id '${id}' is reserved`);
    const prev = owners.get(id);
    if (prev) errors.push(`${owner}: id '${id}' already used by ${prev}`);
    else owners.set(id, owner);
  };

  const forms = new Map<string, FormSpec>();
  for (const entry of input.forms) {
    const where = `forms/${entry.dir}/form.json`;
    if (!checkForm(entry.spec)) {
      errors.push(...(checkForm.errors ?? []).map((e) => `${where}: ${e.instancePath} ${e.message}`));
      continue;
    }
    const form = entry.spec as unknown as FormSpec;
    if (form.id !== entry.dir) errors.push(`${where}: id '${form.id}' must equal directory name '${entry.dir}'`);
    claim(form.id, where);
    forms.set(form.id, form);
    checkStructure(form, where, errors);

    for (const lang of formLangs(form)) {
      const edition = form.editions[lang]!;
      const files = entry.editions[lang] ?? {};
      const at = `${where} [${lang}]`;
      if (files.missing?.length) errors.push(`${at}: missing files: ${files.missing.join(', ')}`);
      checkRights(edition, at, errors);
      if (!isPublishable(edition)) {
        const unverified = edition.source.transcription && !edition.source.transcriptionVerifiedBy;
        const why = `${unverified ? 'transcription not verified by a person, ' : ''}rights '${edition.rights.status}'`;
        unpublished.push(`${form.id} [${lang}]: ${why}`);
      }
      const view = editionView(form, lang);
      if (files.sourceText !== undefined) checkWording(view, lang, edition, files.sourceText, at, errors);
      if (edition.template && files.map) {
        const mapWhere = `forms/${entry.dir}/${edition.template.map}`;
        if (checkMap(files.map)) {
          checkMapSemantics(view, files.map as unknown as TemplateMap, files.pageSizes ?? [], mapWhere, errors, warnings);
        } else {
          errors.push(...(checkMap.errors ?? []).map((e) => `${mapWhere}: ${e.instancePath} ${e.message}`));
        }
      }
    }
  }

  for (const b of input.bundles) {
    const where = `bundles/${b.file}`;
    if (!checkBundle(b.spec)) {
      errors.push(...(checkBundle.errors ?? []).map((e) => `${where}: ${e.instancePath} ${e.message}`));
      continue;
    }
    const bundle = b.spec as unknown as BundleSpec;
    if (`${bundle.id}.json` !== b.file) errors.push(`${where}: id '${bundle.id}' must equal file name`);
    claim(bundle.id, where);
    for (const id of bundle.forms) if (!forms.has(id)) errors.push(`${where}: unknown form '${id}'`);
  }
  return { errors, warnings, unpublished };
}

function checkRights(edition: Edition, at: string, errors: string[]) {
  const r = edition.rights;
  const need = (cond: unknown, what: string) => { if (!cond) errors.push(`${at}: rights '${r.status}' requires ${what}`); };
  if (r.status === 'open-license') { need(r.license, 'license'); need(r.licenseUrl, 'licenseUrl'); }
  if (r.status === 'free-to-use-statement') { need(r.statement, 'statement (verbatim quote)'); need(r.statementUrl, 'statementUrl'); }
  if (r.status === 'permission-granted') need(r.evidence, 'evidence');
  if (edition.source.transcriptionVerifiedBy && !edition.source.transcription) {
    errors.push(`${at}: transcriptionVerifiedBy without transcription`);
  }
}

/** Every text an edition shows, with a location for messages. */
export function editionTexts(form: FormSpec, lang: Lang, errors: string[], where: string): { at: string; text: string }[] {
  const langs = formLangs(form);
  const out: { at: string; text: string }[] = [];
  /** optional: instructions/help may exist in only some editions (shown only there). */
  const add = (text: I18n | undefined, at: string, optional = false) => {
    if (text === undefined) return;
    if (typeof text === 'string') { out.push({ at, text }); return; }
    for (const l of Object.keys(text)) {
      if (!langs.includes(l as Lang)) errors.push(`${where}: ${at} has text for '${l}' without an official edition`);
    }
    const value = text[lang];
    if (value === undefined || !value.trim()) {
      if (!optional) errors.push(`${where} [${lang}]: ${at} lacks the '${lang}' text`);
    } else out.push({ at, text: value });
  };
  const addOptions = (options: Option[], at: string) => {
    for (const o of options) {
      add(o.label, `${at}[${o.value}].label`);
      add(o.description, `${at}[${o.value}].description`);
    }
  };
  for (const [name, set] of Object.entries(form.optionSets ?? {})) addOptions(set, `optionSets.${name}`);
  const walk = (items: Item[], prefix: string) => {
    for (const item of items) {
      const path = prefix + item.id;
      add(item.label, `${path}.label`);
      add(item.help, `${path}.help`, true);
      switch (item.type) {
        case 'info': add(item.text, `${path}.text`, true); break;
        case 'choice': if (typeof item.options !== 'string') addOptions(item.options, `${path}.options`); break;
        case 'text': add(item.placeholder, `${path}.placeholder`); break;
        case 'number': add(item.unit, `${path}.unit`); break;
        case 'table':
          add(item.rowHeader, `${path}.rowHeader`);
          for (const c of item.columns) {
            add(c.label, `${path}.${c.id}.label`);
            add(c.unit, `${path}.${c.id}.unit`);
            add(c.placeholder, `${path}.${c.id}.placeholder`);
          }
          for (const r of item.rows) {
            if ('heading' in r) add(r.heading, `${path}.heading`);
            else add(r.label, `${path}.${r.id}`);
          }
          break;
        case 'group': walk(item.items, path + '.'); break;
        default: break;
      }
    }
  };
  walk(form.items, '');
  for (const s of form.scores ?? []) { add(s.label, `scores.${s.id}.label`); add(s.note, `scores.${s.id}.note`); }
  return out;
}

/** Verbatim policy: every text of the edition must occur in the official source. */
function checkWording(form: FormSpec, lang: Lang, edition: Edition, sourceText: string, at: string, errors: string[]) {
  const haystacks = wordingHaystacks(sourceText);
  const texts = [{ at: 'title', text: edition.title }, ...editionTexts(form, lang, errors, at.replace(/ \[\w+\]$/, ''))];
  for (const { at: loc, text } of texts) {
    // Headings are often set in capitals ("PATIENT HEALTH QUESTIONNAIRE-9"); for the title only the
    // letters must match, not their case.
    const fold = (x: string) => (loc === 'title' ? x.toLowerCase() : x);
    const needle = fold(normalizeWording(text));
    if (!haystacks.some((h) => fold(h).includes(needle))) {
      errors.push(`${at}: ${loc} is not verbatim in ${edition.source.transcription ?? edition.source.file}: "${text.slice(0, 80)}"`);
    }
  }
  // What is declared as "not part of this edition" must exist too, or the declaration is stale.
  for (const text of edition.source.otherText ?? []) {
    if (!haystacks.some((h) => h.includes(normalizeWording(text)))) {
      errors.push(`${at}: source.otherText is not in ${edition.source.transcription ?? edition.source.file}: "${text.slice(0, 80)}"`);
    }
  }
}

/** Rules the schema cannot express: unique ids, option sets, edition-only items, conditions, scores. */
function checkStructure(form: FormSpec, where: string, errors: string[]) {
  checkIdsAndOptions(form, where, errors);
  let all: Field[] = [];
  try { all = fields(form); } catch (e) { errors.push(`${where}: ${(e as Error).message}`); }
  checkEditionOnly(form, where, errors);
  checkConditions(all, where, errors);
  checkScores(form, all, where, errors);
}

/** Ids are unique among siblings, option values within their list; every option set exists and is used. */
function checkIdsAndOptions(form: FormSpec, where: string, errors: string[]) {
  const usedSets = new Set<string>();
  const unique = (values: string[], message: (value: string) => string) => {
    const seen = new Set<string>();
    for (const v of values) {
      if (seen.has(v)) errors.push(`${where}: ${message(v)}`);
      seen.add(v);
    }
  };
  const checkOptions = (options: Option[], at: string) =>
    unique(options.map((o) => o.value), (v) => `${at} duplicate option value '${v}'`);
  for (const [name, set] of Object.entries(form.optionSets ?? {})) checkOptions(set, `optionSets.${name}`);

  const walk = (items: Item[], prefix: string) => {
    unique(items.map((item) => item.id), (id) => `duplicate id '${prefix}${id}'`);
    for (const item of items) {
      const path = prefix + item.id;
      switch (item.type) {
        case 'choice':
          if (typeof item.options !== 'string') checkOptions(item.options, `${path}.options`);
          else {
            usedSets.add(item.options);
            if (!form.optionSets?.[item.options]) errors.push(`${where}: ${path} uses unknown option set '${item.options}'`);
          }
          break;
        case 'table':
          unique(item.columns.map((c) => c.id), (id) => `${path} duplicate column '${id}'`);
          unique(item.rows.flatMap((r) => ('heading' in r ? [] : [r.id])), (id) => `${path} duplicate row '${id}'`);
          break;
        case 'group': walk(item.items, path + '.'); break;
        default: break;
      }
    }
  };
  walk(form.items, '');
  for (const name of Object.keys(form.optionSets ?? {})) {
    if (!usedSets.has(name)) errors.push(`${where}: option set '${name}' is unused`);
  }
}

/** Items limited to some editions (`only`): the languages must be editions, and scores must work in every edition. */
function checkEditionOnly(form: FormSpec, where: string, errors: string[]) {
  const langs = formLangs(form);
  const limited = new Set<string>();
  const walk = (items: Item[], prefix: string, inherited: boolean) => {
    for (const item of items) {
      const path = prefix + item.id;
      for (const l of item.only ?? []) {
        if (!langs.includes(l)) errors.push(`${where}: ${path} is limited to '${l}', which is not an edition`);
      }
      const here = inherited || !!item.only;
      if (here) limited.add(path);
      if (item.type === 'group') walk(item.items, path + '.', here);
    }
  };
  walk(form.items, '', false);
  for (const s of form.scores ?? []) {
    for (const p of s.items) {
      if (limited.has(p)) errors.push(`${where}: score '${s.id}' uses '${p}', which does not exist in every edition`);
    }
  }
}

const parentPath = (path: string) => path.slice(0, path.lastIndexOf('.') + 1);

/**
 * Conditions (`when`) must point at an earlier choice field and name its option values.
 * One exception: a later field of the same group, for a box printed after the blank it
 * replaces ("_____ days per week" / "No walking").
 */
function checkConditions(all: Field[], where: string, errors: string[]) {
  const byPath = new Map(all.map((f) => [f.path, f]));
  const order = new Map(all.map((f, i) => [f.path, i]));
  for (const f of all) {
    for (const when of f.when) {
      for (const c of 'any' in when ? when.any : [when]) {
        const target = byPath.get(c.field);
        if (!target || target.kind !== 'choice') {
          errors.push(`${where}: ${f.path} depends on '${c.field}', which is not a choice`);
          continue;
        }
        const sameGroup = parentPath(f.path) !== '' && parentPath(f.path) === parentPath(c.field) && c.field !== f.path;
        if (order.get(c.field)! >= order.get(f.path)! && !sameGroup) errors.push(`${where}: ${f.path} depends on '${c.field}', which comes later`);
        const values = new Set(target.options.map((o) => o.value));
        for (const v of [...(c.in ?? []), ...(c.notIn ?? [])]) {
          if (!values.has(v)) errors.push(`${where}: ${f.path} condition names unknown option '${c.field}=${v}'`);
        }
        if (!c.in && !c.notIn) errors.push(`${where}: ${f.path} condition on '${c.field}' needs 'in' or 'notIn'`);
      }
    }
  }
}

/** Scores have unique ids and add up choice fields whose options all have a numeric score. */
function checkScores(form: FormSpec, all: Field[], where: string, errors: string[]) {
  const byPath = new Map(all.map((f) => [f.path, f]));
  const ids = new Set<string>();
  for (const s of form.scores ?? []) {
    if (ids.has(s.id)) errors.push(`${where}: duplicate score '${s.id}'`);
    ids.add(s.id);
    if (s.method === 'value' && s.items.length !== 1) errors.push(`${where}: score '${s.id}' with method 'value' needs exactly one item`);
    for (const p of s.items) {
      const f = byPath.get(p);
      if (!f || f.kind !== 'choice') {
        errors.push(`${where}: score '${s.id}' references '${p}' which is not a choice`);
        continue;
      }
      for (const o of f.options) {
        if (Number.isNaN(optionScore(o))) errors.push(`${where}: score '${s.id}': option '${p}=${o.value}' has no numeric score`);
      }
    }
  }
}

function checkMapSemantics(
  form: FormSpec, map: TemplateMap, pageSizes: [number, number][], where: string,
  errors: string[], warnings: string[],
) {
  const byPath = new Map(fields(form).map((f) => [f.path, f]));
  const scoreIds = new Set((form.scores ?? []).map((s) => s.id));
  if (pageSizes.length && pageSizes.length !== map.pages) errors.push(`${where}: map says ${map.pages} pages, PDF has ${pageSizes.length}`);
  const keep = map.keepPages ? new Set(map.keepPages) : undefined;
  for (const p of map.keepPages ?? []) if (p >= map.pages) errors.push(`${where}: keepPages ${p} does not exist`);

  const checkBox = (page: number, rect: number[], at: string) => {
    if (keep && !keep.has(page)) errors.push(`${where}: ${at} is on page ${page}, which keepPages leaves out`);
    const size = pageSizes[page];
    if (!size) { errors.push(`${where}: ${at} page ${page} does not exist`); return; }
    const [x0, y0, x1, y1] = rect;
    if (!(x0 < x1 && y0 < y1)) errors.push(`${where}: ${at} rect is empty or inverted`);
    if (x0 < 0 || y0 < 0 || x1 > size[0] || y1 > size[1]) errors.push(`${where}: ${at} rect outside page ${page}`);
  };

  for (const [key, target] of Object.entries(map.fields)) {
    if (target.kind === 'choice') {
      const f = byPath.get(key);
      if (!f || f.kind !== 'choice') { errors.push(`${where}: choice target '${key}' is not a choice field`); continue; }
      const values = new Set(f.options.map((o) => o.value));
      for (const v of Object.keys(target.options)) if (!values.has(v)) errors.push(`${where}: '${key}' maps unknown option '${v}'`);
      for (const v of values) if (!(v in target.options)) errors.push(`${where}: '${key}' option '${v}' has no box`);
      for (const [v, box] of Object.entries(target.options)) checkBox(box.page, box.rect, `${key}=${v}`);
      continue;
    }
    checkBox(target.page, target.rect, key);
    if (META_KEYS.has(key)) continue;
    if (key.startsWith('score.')) {
      if (!scoreIds.has(key.slice(6))) errors.push(`${where}: unknown score '${key}'`);
      continue;
    }
    if (key.startsWith('meta.')) { errors.push(`${where}: unknown meta key '${key}'`); continue; }
    if (!byPath.has(key)) errors.push(`${where}: unknown answer path '${key}'`);
  }
  for (const path of byPath.keys()) {
    if (!(path in map.fields)) warnings.push(`${where}: answer '${path}' is not drawn on the PDF`);
  }
}
