// Make every published route a real file so a plain static host serves deep links:
//   dist/<id>/index.html and dist/<bundle>/<form>/index.html (+ 404.html).
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { publishableForm } from '../src/core/model';
import { missingSiteData } from '../src/legal';
import { INFO_SEGMENT, PATHS } from '../src/paths';
import { SITE } from '../src/site';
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
for (const route of routes) {
  mkdirSync(join(dist, route), { recursive: true });
  copyFileSync(index, join(dist, route, 'index.html'));
}
copyFileSync(index, join(dist, '404.html'));
console.log(`postbuild: ${outDir}, ${routes.length} routes (${routes.join(', ')})`);
if (reviewForms) console.log(`\nReview build of ${reviewForms.join(', ')}: a preview for the rights holder, not the public site.\nAny static web server shows it, e.g.: python3 -m http.server 4174 -d ${outDir}\n`);

const missing = missingSiteData(SITE);
if (missing.length) {
  console.warn(`\nWARNING: legal notice and privacy policy are incomplete. Fill in src/site.ts before publishing: ${missing.join(', ')}\n`);
}
