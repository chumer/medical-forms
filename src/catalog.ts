// Browser-side catalog, generated at build time by the `catalog` plugin in vite.config.ts.
// Production builds contain only editions cleared for publishing (rights status and
// verified transcription); the dev server shows all editions and marks uncleared ones.
import * as generated from 'virtual:catalog';
import type { BundleSpec, FormSpec, Lang, TemplateMap } from './core/types';

/** True on the dev server: editions that are not cleared for publishing are shown and marked. */
export const SHOW_UNCLEARED: boolean = generated.showUncleared;
/** True in a review build: a preview of single forms for a rights holder (scripts/build-mode.ts). */
export const REVIEW: boolean = generated.review;
export const forms: ReadonlyMap<string, FormSpec> = new Map(generated.forms.map((f) => [f.id, f]));
export const bundles: ReadonlyMap<string, BundleSpec> = new Map(generated.bundles.map((b) => [b.id, b]));

/** The original PDF of an edition and where its answers go; undefined if it has none (a report is generated). */
export function templateFor(form: FormSpec, lang: Lang): { url: string; map: TemplateMap } | undefined {
  return generated.templates[`${form.id}/${lang}`];
}
