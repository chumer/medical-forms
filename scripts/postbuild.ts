// Make every published route a real file so a plain static host serves deep links:
//   dist/<id>/index.html and dist/<bundle>/<form>/index.html (+ 404.html).
// Each file carries the title of its page, and the text and address a link preview shows.
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { editionFor, publishableForm } from '../src/core/model';
import { STRINGS } from '../src/i18n';
import { missingSiteData } from '../src/legal';
import { INFO_SEGMENT, PATHS } from '../src/paths';
import { SITE } from '../src/site';
import { pageFindings, scriptFindings, styleFindings } from './bundle-guard';
import { isOffered, outDir, reviewForms, showUncleared } from './build-mode';
import { formIds, loadBundles, loadForm, ROOT } from './catalog-fs';

const dist = join(ROOT, outDir);
const index = join(dist, 'index.html');

// The same selection as the catalog plugin in vite.config.ts makes.
const published = formIds().filter(isOffered).filter((id) => showUncleared || publishableForm(loadForm(id)));
const routes = [
  ...Object.values(PATHS).filter((path) => path !== PATHS.home).map((path) => path.slice(1)),
  ...published.flatMap((id) => [id, `${id}/${INFO_SEGMENT}`]),
];
for (const { spec: bundle } of reviewForms ? [] : loadBundles()) {
  const members = bundle.forms.filter((id) => published.includes(id));
  if (members.length) routes.push(bundle.id, ...members.map((id) => `${bundle.id}/${id}`));
}

// Shared links are previewed in German, the first language of the site; a questionnaire that
// has no German edition is described in the language it is offered in.
const S = STRINGS.de;
const shown: Record<string, { title: string; description?: string }> = {
  [PATHS.profile.slice(1)]: { title: S.me },
  [PATHS.compose.slice(1)]: { title: S.composeHeading },
  [PATHS.read.slice(1)]: { title: S.readHeading },
  [PATHS.about.slice(1)]: { title: S.about },
  [PATHS.imprint.slice(1)]: { title: S.imprint },
  [PATHS.privacy.slice(1)]: { title: S.privacy },
};
for (const id of published) {
  const form = showUncleared ? loadForm(id) : publishableForm(loadForm(id))!;
  const { lang, edition } = editionFor(form, 'de');
  shown[id] = { title: form.instrument.name, description: STRINGS[lang].shareForm(edition.title) };
  shown[`${id}/${INFO_SEGMENT}`] = { title: S.aboutForm(form.instrument.name) };
}

const html = readFileSync(index, 'utf8');
const attr = (text: string) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const setMeta = (page: string, property: string, change: (old: string) => string) =>
  page.replace(new RegExp(`(<meta property="${property}" content=")([^"]*)`), (_, start: string, old: string) => start + change(old));

/** index.html for one route. */
function pageHtml(route: string): string {
  const { title, description } = shown[route] ?? {};
  let page = setMeta(html, 'og:url', (site) => site + route);
  if (title) {
    const full = attr(`${title} · ${S.appName}`);
    page = setMeta(page.replace(/<title>[^<]*<\/title>/, () => `<title>${full}</title>`), 'og:title', () => full);
  }
  if (description) page = setMeta(page, 'og:description', () => attr(description));
  return page;
}

for (const route of routes) {
  mkdirSync(join(dist, route), { recursive: true });
  writeFileSync(join(dist, route, 'index.html'), pageHtml(route));
}
copyFileSync(index, join(dist, '404.html'));
console.log(`postbuild: ${outDir}, ${routes.length} routes (${routes.join(', ')})`);
if (reviewForms) console.log(`\nReview build of ${reviewForms.join(', ')}: a preview for the rights holder, not the public site.\nAny static web server shows it, e.g.: python3 -m http.server 4174 -d ${outDir}\n`);

// Last look at what will be published, file by file (see bundle-guard.ts).
const base = process.env.BASE_PATH || '/';
const findings = (readdirSync(dist, { recursive: true }) as string[]).flatMap((entry) => {
  const text = () => readFileSync(join(dist, entry), 'utf8');
  const file = relative(ROOT, join(dist, entry));
  if (entry.endsWith('.html')) return pageFindings(file, text(), base);
  if (entry.endsWith('.js')) return scriptFindings(file, text());
  if (entry.endsWith('.css')) return styleFindings(file, text());
  return [];
});
if (findings.length) {
  console.error(`\npostbuild: not fit for publishing:\n  ${findings.join('\n  ')}\n`);
  process.exit(1);
}

const missing = missingSiteData(SITE);
if (missing.length) {
  console.warn(`\nWARNING: legal notice and privacy policy are incomplete. Fill in src/site.ts before publishing: ${missing.join(', ')}\n`);
}
