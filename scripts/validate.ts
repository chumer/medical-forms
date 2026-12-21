// npm run validate [-- --strict]
// Errors: schema, ids/namespace, verbatim wording, rights fields, template maps.
// Warnings: answers not drawn on a template. "unpublished": editions excluded from production builds.
import { validateCatalog } from '../src/core/validate';
import { loadCatalog } from './catalog-fs';

const strict = process.argv.includes('--strict');
const { errors, warnings, unpublished } = validateCatalog(await loadCatalog());
for (const w of warnings) console.warn(`warning: ${w}`);
for (const u of unpublished) console.warn(`not cleared for publishing: ${u}`);
for (const e of errors) console.error(`error: ${e}`);
const failed = errors.length > 0 || (strict && warnings.length > 0);
console.log(`${failed ? 'FAILED' : 'ok'}: ${errors.length} errors, ${warnings.length} warnings, ${unpublished.length} editions not cleared`);
process.exit(failed ? 1 : 0);
