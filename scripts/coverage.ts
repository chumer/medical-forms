// Completeness check: which text of an edition's source is NOT used by the form?
//   npm run coverage -- <formId|all> [lang]
// Prints the leftover text of the official document (for PDFs: only the pages that make up the
// questionnaire, see keepPages). Every leftover line must be explainable: page furniture,
// instructions for marking on paper, fields for the clinician, scoring notes. A leftover question or
// patient field means the form is incomplete.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { editionView, formLangs } from '../src/core/model';
import type { FormSpec, Lang } from '../src/core/types';
import { editionTexts } from '../src/core/validate';
import { formDir, formIds, loadForm, loadTemplate, pdfPageTexts, sourceText, wordingFile } from './catalog-fs';

/**
 * Lines of the source that no form text covers. `titles` are matched without regard to case
 * (headings set in capitals). Words hyphenated at a line break count as covered too.
 */
export function leftover(source: string, texts: string[], titles: string[] = []): string[] {
  const src = source.normalize('NFKC').replace(/\u00ad/g, '');
  const covered = new Uint8Array(src.length);
  const squash = (t: string) => t.normalize('NFKC').replace(/\u00ad/g, '').replace(/\s+/g, '');
  // Single characters (scale numbers) are layout, not wording: they do not hide text.
  const needles = [...new Set(texts.map(squash))].filter((t) => t.length > 1).sort((a, b) => b.length - a.length);
  const titleNeedles = titles.map((t) => squash(t).toLowerCase()).filter((t) => t.length > 1);
  for (const joinHyphens of [false, true]) {
    // View without whitespace (and optionally without line-break hyphens), with a map back to `src`.
    const chars: string[] = [];
    const index: number[] = [];
    for (let i = 0; i < src.length; i++) {
      if (/\s/.test(src[i])) continue;
      if (joinHyphens && src[i] === '-' && /\p{Ll}/u.test(src[i - 1] ?? '') && /^\s+\p{Ll}/u.test(src.slice(i + 1, i + 6))) continue;
      chars.push(src[i]);
      index.push(i);
    }
    const flat = chars.join('');
    const mark = (hay: string, needle: string) => {
      for (let at = hay.indexOf(needle); at >= 0; at = hay.indexOf(needle, at + needle.length)) {
        for (let k = index[at]; k <= index[at + needle.length - 1]; k++) covered[k] = 1;
      }
    };
    for (const needle of needles) mark(flat, needle);
    for (const needle of titleNeedles) mark(flat.toLowerCase(), needle);
  }
  const lines: string[] = [];
  let cur = '';
  for (let i = 0; i <= src.length; i++) {
    if (i < src.length && !covered[i] && src[i] !== '\n') { cur += src[i]; continue; }
    const t = cur.replace(/\s+/g, ' ').trim();
    // Skip scale numbers, checkbox glyphs, dot leaders, blanks and stray punctuation.
    if (t && !/^[\d\s.,…_\-–|=+():*OF□☐\uF000-\uF8FF]*$/u.test(t)) lines.push(t);
    cur = '';
  }
  return lines;
}

/** Leftover of an edition's source; undefined if an article has no section markers. */
export function editionLeftover(form: FormSpec, lang: Lang, source: string): string[] | undefined {
  const edition = form.editions[lang]!;
  const file = wordingFile(edition);
  let text = source;
  const section = edition.source.section;
  if (section) {
    const flat = source.replace(/\s+/g, ' ');
    const from = flat.indexOf(section.from);
    const to = flat.indexOf(section.to, from + 1);
    if (from < 0 || to < 0) throw new Error(`${form.id} [${lang}]: source.section not found in ${file}`);
    text = flat.slice(from, to);
  } else if (/\.html?$/.test(file)) {
    // A web page (an article) holds much more than the questionnaire; without markers nothing can be said.
    return undefined;
  }
  const texts = editionTexts(editionView(form, lang), lang, [], form.id).map((t) => t.text);
  // Text declared as belonging to another edition (the other column of a bilingual table) is set aside.
  return leftover(text, [...texts, ...(edition.source.otherText ?? [])], [edition.title]);
}

/** Text of the edition's source document; for PDFs only the pages that make up the questionnaire. */
export async function editionSource(form: FormSpec, lang: Lang): Promise<string> {
  const edition = form.editions[lang]!;
  const dir = formDir(form.id);
  const { file, transcription } = edition.source;
  if (transcription || !file.endsWith('.pdf')) return sourceText(dir, file, transcription);
  const pages = await pdfPageTexts(readFileSync(join(dir, file)));
  // If the source is also the template, its map says which pages are the questionnaire.
  const keepPages = edition.template?.pdf === file ? loadTemplate(form, lang)?.map.keepPages : undefined;
  return (keepPages ?? pages.map((_, i) => i)).map((i) => pages[i]).join('\n');
}

if (process.argv[1]?.endsWith('coverage.ts')) await main();

async function main() {
  const [target = 'all', onlyLang] = process.argv.slice(2);
  for (const id of target === 'all' ? formIds() : [target]) {
    const form = loadForm(id);
    for (const lang of formLangs(form).filter((l) => !onlyLang || l === onlyLang)) {
      const heading = `\n== ${id} [${lang}] ${wordingFile(form.editions[lang]!)}`;
      const rest = editionLeftover(form, lang, await editionSource(form, lang));
      if (rest === undefined) {
        console.log(`${heading}: the source is an article; add source.section to check it`);
        continue;
      }
      console.log(`${heading}: ${rest.length} leftover line(s)`);
      for (const line of rest) console.log(`   ${line}`);
    }
  }
}
