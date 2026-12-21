// Fill each edition of a form with deterministic sample answers to verify template maps visually.
//   npm run sample-pdf -- <formId|all> [--debug]
// Writes out/<id>.<lang>.template.pdf (+ .debug.pdf with all target boxes outlined)
// and out/<id>.<lang>.report.pdf. Render to PNG: python3 tools/render_pdf.py out/<file>.pdf
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { editionView, formLangs, shownAnswers } from '../src/core/model';
import { fillTemplate } from '../src/pdf/fill';
import { pdfFooter } from '../src/pdf/notes';
import { generateReport } from '../src/pdf/report';
import { formIds, loadForm, loadTemplate, ROOT } from './catalog-fs';
import { sampleAnswers } from './sample-answers';

const args = process.argv.slice(2);
const debug = args.includes('--debug');
const target = args.find((a) => !a.startsWith('--')) ?? 'all';
const ids = target === 'all' ? formIds() : [target];
const outDir = join(ROOT, 'out');
mkdirSync(outDir, { recursive: true });
const profile = { firstName: 'Erika', lastName: 'Mustermann', birthdate: '1980-04-12', helped: true, helper: 'Tochter' };
// The longest texts the app adds: answered over several days, with someone's help.
const ANSWERED = { from: '2026-01-18', to: '2026-01-20' };
const footer = pdfFooter('de', ANSWERED, profile, '2026-01-27');

for (const id of ids) {
  const form = loadForm(id);
  const answers = shownAnswers(form, sampleAnswers(form));
  for (const lang of formLangs(form)) {
    const ctx = { form: editionView(form, lang), answers, profile, lang, answered: ANSWERED };
    const t = loadTemplate(form, lang);
    if (t) {
      const footerLines = [form.editions[lang]!.attribution, footer];
      writeFileSync(join(outDir, `${id}.${lang}.template.pdf`), await fillTemplate(t.pdf, t.map, ctx, { footer: footerLines }));
      if (debug) writeFileSync(join(outDir, `${id}.${lang}.debug.pdf`), await fillTemplate(t.pdf, t.map, ctx, { debug: true }));
    }
    writeFileSync(join(outDir, `${id}.${lang}.report.pdf`), await generateReport(ctx, [footer]));
  }
  console.log(`wrote out/${id}.*`);
}
