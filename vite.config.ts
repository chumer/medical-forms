import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { formLangs, publishableForm } from './src/core/model';
import type { BundleSpec, FormSpec } from './src/core/types';
import { bundleGuard, CSP } from './scripts/bundle-guard';
import { checkReviewForms, isOffered, outDir, reviewForms, showUncleared as unclearedInBuild } from './scripts/build-mode';
import { bundleFiles, formDirs, ROOT } from './scripts/catalog-dirs';

/** A review build (REVIEW_FORMS) is a preview for a rights holder: keep it out of search engines. */
const noindex = (): Plugin => ({
  name: 'noindex',
  apply: () => !!reviewForms,
  transformIndexHtml: (html) =>
    html.replace('<meta name="referrer"', '<meta name="robots" content="noindex, nofollow" />\n    <meta name="referrer"'),
});

/**
 * What a link to the site looks like when it is shared (Open Graph: messengers, mail programs,
 * social networks). The picture and the address must be absolute, so they need SITE_URL, e.g.
 * SITE_URL=https://example.org/ – without it only title and text are given.
 * scripts/postbuild.ts adapts title, text and address for each page.
 */
const siteUrl = process.env.SITE_URL ?? '';
if (siteUrl && !/^https:\/\/.+\/$/.test(siteUrl)) throw new Error(`SITE_URL must be an https address that ends with '/': ${siteUrl}`);

const sharing = (): Plugin => ({
  name: 'sharing',
  apply: 'build',
  transformIndexHtml: (html) => {
    const description = /<meta name="description" content="([^"]*)"/.exec(html)![1];
    const tags = [
      ['og:type', 'website'],
      ['og:site_name', 'medicalforms'],
      ['og:locale', 'de_AT'],
      ['og:title', 'medicalforms – Fragebögen in Ihrem Tempo'],
      ['og:description', description],
      ...(siteUrl ? [
        ['og:url', siteUrl],
        ['og:image', `${siteUrl}og.png`],
        ['og:image:width', '1200'],
        ['og:image:height', '630'],
        ['og:image:alt', 'medicalforms – Fragebögen in Ihrem Tempo. Am Bildschirm ausfüllen, mit Pausen, ohne Konto. Ihre Antworten bleiben auf Ihrem Gerät.'],
      ] : []),
    ].map(([property, content]) => `    <meta property="${property}" content="${content}" />`);
    if (siteUrl) tags.push('    <meta name="twitter:card" content="summary_large_image" />');
    return html.replace('    <title>', `${tags.join('\n')}\n    <title>`);
  },
});

/**
 * The Content Security Policy (scripts/bundle-guard.ts) as the first tag of every page.
 * Not applied in dev because Vite's hot reloading needs inline scripts and a websocket.
 */
const csp = (): Plugin => ({
  name: 'csp',
  apply: 'build',
  transformIndexHtml(html) {
    const first = '<meta charset="UTF-8" />';
    if (!html.includes(first)) throw new Error(`index.html: ${first} not found, the Content Security Policy has no place`);
    return html.replace(first, `${first}\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`);
  },
});

/**
 * virtual:catalog — forms, bundles and template PDFs.
 * Production builds contain only editions cleared for publishing: the texts and
 * PDFs of other editions are not even emitted. Dev shows everything (marked).
 * A review build (see scripts/build-mode.ts) contains only the forms named in REVIEW_FORMS.
 */
const catalog = (): Plugin => {
  let showUncleared = true;
  return {
    name: 'catalog',
    configResolved(config) {
      showUncleared = config.command === 'serve' || unclearedInBuild;
    },
    resolveId: (id) => (id === 'virtual:catalog' ? '\0virtual:catalog' : undefined),
    load(id) {
      if (id !== '\0virtual:catalog') return;
      // Reading through `read` makes the dev server reload when a form, map or bundle changes.
      const read = (path: string) => { this.addWatchFile(path); return JSON.parse(readFileSync(path, 'utf8')); };
      const forms: FormSpec[] = [];
      /** One `import pdfN from '….pdf?url'` per template, so Vite emits the PDF as an asset. */
      const imports: string[] = [];
      /** Entries of the exported `templates` object: "<form>/<lang>": { url, map }. */
      const templates: string[] = [];
      const excluded: string[] = [];
      const dirs = formDirs();
      checkReviewForms([...dirs.keys()]);
      for (const [dir, path] of dirs) {
        if (!isOffered(dir)) continue;
        const all = read(join(path, 'form.json')) as FormSpec;
        const form = showUncleared ? all : publishableForm(all);
        for (const lang of formLangs(all)) if (!form?.editions[lang]) excluded.push(`${dir} [${lang}]`);
        if (!form) continue;
        forms.push(form);
        for (const lang of formLangs(form)) {
          const template = form.editions[lang]!.template;
          if (!template) continue;
          const name = `pdf${imports.length}`;
          imports.push(`import ${name} from ${JSON.stringify(`/${relative(ROOT, join(path, template.pdf))}?url`)};`);
          const map = read(join(path, template.map));
          templates.push(`${JSON.stringify(`${dir}/${lang}`)}: { url: ${name}, map: ${JSON.stringify(map)} }`);
        }
      }
      if (excluded.length) this.warn(`editions not cleared for publishing, excluded: ${excluded.join(', ')}`);

      // Bundles list only the forms that are offered; a bundle without any is left out.
      const offered = new Set(forms.map((f) => f.id));
      // A review build shows single forms only.
      const bundles = reviewForms ? [] : [...bundleFiles().values()]
        .map((file) => read(file) as BundleSpec)
        .map((bundle) => ({ ...bundle, forms: bundle.forms.filter((formId) => offered.has(formId)) }))
        .filter((bundle) => bundle.forms.length);
      return [
        ...imports,
        `export const showUncleared = ${showUncleared};`,
        `export const review = ${!!reviewForms};`,
        `export const forms = ${JSON.stringify(forms)};`,
        `export const bundles = ${JSON.stringify(bundles)};`,
        `export const templates = {${templates.join(',\n')}};`,
      ].join('\n');
    },
  };
};

/**
 * Path the site is served under: '/' on its own domain, '/<repository>/' on GitHub Pages
 * (BASE_PATH=/medical-forms/ npm run build). The app reads it in src/base.ts.
 */
const base = process.env.BASE_PATH || '/';
if (!base.startsWith('/') || !base.endsWith('/')) throw new Error(`BASE_PATH must start and end with '/': ${base}`);

export default defineConfig({
  base,
  plugins: [catalog(), csp(), noindex(), sharing(), bundleGuard()],
  // No modulepreload polyfill: it would be a second place that fetches, and every browser this build targets preloads by itself.
  build: { assetsInlineLimit: 0, target: 'es2022', outDir, modulePreload: { polyfill: false } },
  test: { environment: 'node' },
});
