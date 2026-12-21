// Where the catalog lives on disk; read by the catalog plugin (vite.config.ts) and scripts/catalog-fs.ts.
//
//   forms/<id>/        bundles/<id>.json          the catalog in the repository
//   local/forms/<id>/  local/bundles/<id>.json    additions kept out of the repository (local/ is
//                                                 ignored by git): forms that may not be published
//                                                 yet. A form or bundle found there replaces the one
//                                                 of the same name in the repository.
//
//   LOCAL_FORMS=0 npm run build    build exactly what the repository contains
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const ROOT = resolve(import.meta.dirname, '..');

const bases = process.env.LOCAL_FORMS === '0' ? [ROOT] : [ROOT, join(ROOT, 'local')];
const entries = (dir: string) => (existsSync(dir) ? readdirSync(dir) : []);

/** Directory of every form by id: the directories that have a form.json. */
export function formDirs(): Map<string, string> {
  const found = new Map<string, string>();
  for (const base of bases) {
    for (const id of entries(join(base, 'forms'))) {
      if (existsSync(join(base, 'forms', id, 'form.json'))) found.set(id, join(base, 'forms', id));
    }
  }
  return new Map([...found].sort(([a], [b]) => a.localeCompare(b)));
}

/** Path of every bundle file by file name. */
export function bundleFiles(): Map<string, string> {
  const found = new Map<string, string>();
  for (const base of bases) {
    for (const file of entries(join(base, 'bundles'))) {
      if (file.endsWith('.json')) found.set(file, join(base, 'bundles', file));
    }
  }
  return new Map([...found].sort(([a], [b]) => a.localeCompare(b)));
}
