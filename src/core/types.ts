// Data model of the form framework.
//
// A form is described by these artifacts in `forms/<id>/`:
//   form.json                 - content: questions, options, texts per official edition
//   sources/                  - copies of the official documents (wording reference)
//   template.<lang>.pdf       - optional original PDF to draw answers on
//   template.<lang>.map.json  - where each answer is drawn onto that PDF
// Bundles (`bundles/<id>.json`) group forms. Form and bundle ids share ONE
// top-level namespace (they become URL paths like /phq-9 or /<bundle>).
//
// The JSON schemas in `schema/` mirror these types and are what AI authoring uses.
//
// Wording policy: every text of a language must be copied verbatim from that
// language's official edition (see Edition). There are no own translations;
// a form is only offered in the languages that have an official edition.

export const LANGS = ['de', 'en'] as const;
export type Lang = (typeof LANGS)[number];
export const isLang = (value: unknown): value is Lang => (LANGS as readonly unknown[]).includes(value);

/** Plain string (language independent) or per-language text. */
export type I18n = string | Partial<Record<Lang, string>>;

export interface Option {
  /** Stored answer value. Stable: never change it once published. */
  value: string;
  label: I18n;
  description?: I18n;
  /** Numeric value used by scores. Defaults to Number(value). */
  score?: number;
}

interface ItemBase {
  /** Unique within its parent. Answer path = parent ids + own id joined by '.'. */
  id: string;
  /** The question. A choice without label is asked by the group or form around it (a single scale). */
  label?: I18n;
  help?: I18n;
  /**
   * Show and count the item only while the condition holds, e.g. severity only if the symptom
   * is present. Only for conditions the source itself states ("If fatigue is present …").
   */
  when?: When;
  /** Not required for the questionnaire to count as complete (free-text lines). */
  optional?: boolean;
  /** The item exists only in these editions (a question only the German form has). Default: all. */
  only?: Lang[];
}

/** Holds if the answer of `field` is one of `in` / none of `notIn`. Unanswered satisfies `notIn`, fails `in`. */
export interface Condition {
  /** Answer path of a choice item, e.g. "q1.frequency". */
  field: string;
  in?: string[];
  notIn?: string[];
}
export type When = Condition | { any: Condition[] };

export interface InfoItem extends ItemBase {
  type: 'info';
  text: I18n;
}

export interface ChoiceItem extends ItemBase {
  type: 'choice';
  /** Inline options or the name of an entry in `optionSets`. */
  options: string | Option[];
  /**
   * row = horizontal tiles with label and description, list = one option per line (default),
   * scale = label-only tiles with the chosen option's description below (long scales whose
   * legend the source prints once).
   */
  layout?: 'row' | 'list' | 'scale';
}

export interface TextItem extends ItemBase {
  type: 'text';
  multiline?: boolean;
  placeholder?: I18n;
}

export interface NumberItem extends ItemBase {
  type: 'number';
  min?: number;
  max?: number;
  unit?: I18n;
}

export interface DateItem extends ItemBase {
  type: 'date';
}

export interface TableColumn {
  id: string;
  label: I18n;
  input: 'text' | 'number';
  unit?: I18n;
  placeholder?: I18n;
}

export type TableRow = { id: string; label: I18n } | { heading: I18n };

export interface TableItem extends ItemBase {
  type: 'table';
  /** Header label of the first column (the row labels). */
  rowHeader?: I18n;
  columns: TableColumn[];
  rows: TableRow[];
}

export interface GroupItem extends ItemBase {
  type: 'group';
  items: Item[];
}

export type Item = InfoItem | ChoiceItem | TextItem | NumberItem | DateItem | TableItem | GroupItem;

export interface Score {
  id: string;
  label: I18n;
  /** sum: add option scores; value: score of the single referenced choice. */
  method: 'sum' | 'value';
  /** Answer paths of choice items. */
  items: string[];
  /** Only compute when all items are answered (default true). */
  requireAll?: boolean;
  /** Multiply the result; only where the instrument defines it (e.g. percentage = raw × 4). */
  factor?: number;
  /** Text shown with the score; must be the instrument's own wording. */
  note?: I18n;
}

/**
 * Rights status of one edition (one language version) of an instrument.
 * Only PUBLISHABLE statuses are included in production builds.
 */
export type RightsStatus =
  | 'open-license'          // e.g. CC BY; needs license + licenseUrl
  | 'free-to-use-statement' // rights holder states free use; needs statement + statementUrl
  | 'permission-granted'    // written permission; needs evidence
  | 'reported-free'         // only secondary sources say it is free: not enough
  | 'unknown';

export const PUBLISHABLE: readonly RightsStatus[] = ['open-license', 'free-to-use-statement', 'permission-granted'];

export interface Rights {
  status: RightsStatus;
  holder: string;
  license?: string;
  licenseUrl?: string;
  /** Verbatim quote of the rights holder. */
  statement?: string;
  statementUrl?: string;
  /** Where the written permission is archived. */
  evidence?: string;
  notes?: string;
}

export interface SourceDoc {
  /** Copy of the official document, relative to the form directory (pdf, html or image). */
  file: string;
  /** For image sources: plain-text transcription used for the wording check. */
  transcription?: string;
  /** Person and date who checked the transcription against the image. Required for publishing. */
  transcriptionVerifiedBy?: string;
  /**
   * For sources that contain more than the questionnaire (an article): where the questionnaire
   * starts and what follows it. Used by the completeness check (npm run coverage).
   */
  section?: { from: string; to: string };
  /**
   * Text of the source that is known not to belong to this edition, verbatim: for example the
   * English original printed next to a translation in a two-column table. The completeness check
   * sets it aside; the validator makes sure the source still has it.
   */
  otherText?: string[];
}

/**
 * One official language version. All texts of this language in form.json must
 * appear verbatim in `source` (checked by the validator). No own translations.
 */
export interface Edition {
  kind: 'original' | 'translation';
  /** Full title as printed in the source; shown on the information page. */
  title: string;
  citation: string;
  /** Who translated this edition, as named in the source (translations only). */
  translators?: string;
  url: string;
  /** ISO date the source was downloaded. */
  retrieved: string;
  source: SourceDoc;
  rights: Rights;
  /** Original PDF to draw the answers on (file names relative to the form directory). */
  template?: { pdf: string; map: string };
  /** Printed on every output PDF of this edition. */
  attribution: string;
  /** Deviations from the source document (e.g. omitted study-specific items). */
  notes?: string;
}

export interface FormSpec {
  id: string;
  /** Bump when answer paths or option values change; old local answers are then kept separately. */
  version: number;
  instrument: {
    /** Short name used everywhere in the app, the same in every language, e.g. "PHQ-9". */
    name: string;
    /** Who developed the instrument, as named in the original publication. */
    developers: string;
    /** Year of the original publication. */
    year: number;
    /** Citation of the original publication. */
    citation: string;
    /** Link to the original publication (DOI link preferred). */
    url?: string;
  };
  /** Official language versions. Keys are the languages the form is available in. */
  editions: Partial<Record<Lang, Edition>>;
  optionSets?: Record<string, Option[]>;
  items: Item[];
  scores?: Score[];
}

export interface BundleSpec {
  id: string;
  title: I18n;
  description?: I18n;
  forms: string[];
}

/** Rectangle in PDF points, origin TOP-LEFT of the page: [x0, y0, x1, y1]. */
export type Rect = [number, number, number, number];

export interface Box {
  page: number;
  rect: Rect;
}

export interface TextTarget extends Box {
  kind: 'text';
  fontSize?: number;
  align?: 'left' | 'center' | 'right';
}

export interface ChoiceTarget {
  kind: 'choice';
  /** Drawn mark. cross (default) fits into the box, check is a tick, circle surrounds the box ("circle the number"). */
  mark?: 'cross' | 'check' | 'circle';
  options: Record<string, Box>;
}

export type Target = TextTarget | ChoiceTarget;

export interface TemplateMap {
  /** Expected page count of the PDF, checked by the validator. */
  pages: number;
  /** 0-based pages that make up the questionnaire; others (cover, licence, manual) are left out. Default: all. */
  keepPages?: number[];
  fontSize?: number;
  /**
   * Keys are value sources:
   *   <answer path>        e.g. "q1", "q1.frequency", "protocol.min1.hr"
   *   score.<scoreId>      computed score
   *   meta.name | meta.firstName | meta.lastName | meta.birthdate | meta.date
   *   meta.stamp (name, birth date and date as a block)
   * The date is the day the answers were given (see AnswerDays), not the day the PDF is made.
   */
  fields: Record<string, Target>;
}

export type Answers = Record<string, string>;

export interface Profile {
  firstName?: string;
  lastName?: string;
  birthdate?: string;
  /** Someone helps with filling in; noted on every PDF. */
  helped?: boolean;
  /** Who helps, in the person's own words ("my daughter"). */
  helper?: string;
}
