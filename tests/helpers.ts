// Shared by the tests that change the catalog to see what the validator says.
import { validateCatalog, type CatalogInput } from '../src/core/validate';
import { loadCatalog } from '../scripts/catalog-fs';

/** The real catalog as found on disk. Clone it before changing anything. */
export const catalog = await loadCatalog();
export const clone = (c: CatalogInput): CatalogInput => structuredClone(c);
/** The (untyped) form.json of a form, to break it on purpose. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const spec = (c: CatalogInput, id: string) => c.forms.find((f) => f.dir === id)!.spec as any;
/** All validation errors as one text, for `toMatch`. */
export const errorsOf = (c: CatalogInput) => validateCatalog(c).errors.join('\n');
