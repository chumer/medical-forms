// Node-side access to the form catalog (validator, scripts, tests); see catalog-dirs.ts for where it lives.
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { CatalogInput, EditionFiles } from '../src/core/validate';
import type { BundleSpec, Edition, FormSpec, Lang, TemplateMap } from '../src/core/types';
import { bundleFiles, formDirs, ROOT } from './catalog-dirs';

export { ROOT };

const readJson = (p: string) => JSON.parse(readFileSync(p, 'utf8'));

// ---------------------------------------------------------------- text of source documents

/** Plain text of each page of a PDF. */
export async function pdfPageTexts(bytes: Uint8Array): Promise<string[]> {
  const doc = await getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    pages.push(content.items.map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '')).join(''));
  }
  await doc.cleanup();
  return pages;
}

/** Plain text of a PDF (all pages). */
export async function pdfText(bytes: Uint8Array): Promise<string> {
  return (await pdfPageTexts(bytes)).map((page) => `${page}\n`).join('');
}

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', ge: '≥', le: '≤', copy: '©',
};

/** Visible text of an HTML document. */
export function htmlText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}

/** The file an edition's wording is checked against: the transcription of an image source, else the source itself. */
export const wordingFile = (edition: Edition) => edition.source.transcription ?? edition.source.file;

/** Text used for the verbatim check of an edition's source. */
export async function sourceText(dir: string, file: string, transcription?: string): Promise<string> {
  if (transcription) return readFileSync(join(dir, transcription), 'utf8');
  const path = join(dir, file);
  switch (extname(file).toLowerCase()) {
    case '.pdf': return pdfText(readFileSync(path));
    case '.html': case '.htm': return htmlText(readFileSync(path, 'utf8'));
    case '.txt': return readFileSync(path, 'utf8');
    default: throw new Error(`${path}: unsupported source type; images need a transcription`);
  }
}

// ---------------------------------------------------------------- forms and bundles

/** Ids of all forms. */
export const formIds = (): string[] => [...formDirs().keys()];

/** Directory of a form: its form.json, sources and templates. */
export function formDir(id: string): string {
  const dir = formDirs().get(id);
  if (!dir) throw new Error(`unknown form '${id}'`);
  return dir;
}

export function loadForm(id: string): FormSpec {
  return readJson(join(formDir(id), 'form.json'));
}

/** All bundles with their file names, as found on disk (not validated). */
export function loadBundles(): { file: string; spec: BundleSpec }[] {
  return [...bundleFiles()].map(([file, path]) => ({ file, spec: readJson(path) }));
}

/** Everything the validator needs: the specs as found on disk and what their editions refer to. */
export async function loadCatalog(): Promise<CatalogInput> {
  const forms: CatalogInput['forms'] = [];
  for (const [dir, path] of formDirs()) {
    const spec: FormSpec = readJson(join(path, 'form.json'));
    const editions: Partial<Record<string, EditionFiles>> = {};
    for (const [lang, edition] of Object.entries(spec.editions ?? {})) {
      if (edition) editions[lang] = await editionFiles(path, edition);
    }
    forms.push({ dir, spec, editions });
  }
  return { forms, bundles: loadBundles() };
}

/** Source text, template map and page sizes of an edition. The spec is unvalidated: any part may be missing. */
async function editionFiles(formDir: string, edition: Edition): Promise<EditionFiles> {
  const wanted = [edition.source?.file, edition.source?.transcription, edition.template?.pdf, edition.template?.map]
    .filter((f): f is string => !!f);
  const files: EditionFiles = { missing: wanted.filter((f) => !existsSync(join(formDir, f))) };
  if (files.missing!.length) return files;
  if (edition.source?.file) {
    files.sourceText = await sourceText(formDir, edition.source.file, edition.source.transcription);
  }
  if (edition.template) {
    const pdf = await PDFDocument.load(readFileSync(join(formDir, edition.template.pdf)));
    files.map = readJson(join(formDir, edition.template.map));
    files.pageSizes = pdf.getPages().map((p) => [p.getWidth(), p.getHeight()] as [number, number]);
  }
  return files;
}

/** The original PDF of an edition and its map; undefined if the edition has no template. */
export function loadTemplate(form: FormSpec, lang: Lang): { pdf: Uint8Array; map: TemplateMap } | undefined {
  const t = form.editions[lang]?.template;
  if (!t) return undefined;
  const dir = formDir(form.id);
  return { pdf: readFileSync(join(dir, t.pdf)), map: readJson(join(dir, t.map)) };
}
