import { fields } from '../src/core/model';
import type { Answers, FormSpec } from '../src/core/types';

/** Deterministic answers touching every field (for map checks and tests). */
export function sampleAnswers(form: FormSpec): Answers {
  const answers: Answers = {};
  fields(form).forEach((f, i) => {
    if (f.kind === 'choice') answers[f.path] = f.options[(i * 3 + 1) % f.options.length].value;
    else if (f.kind === 'date') answers[f.path] = '2026-01-15';
    else if (f.kind === 'number' || (f.kind === 'cell' && f.input === 'number')) answers[f.path] = String(60 + (i % 40));
    else if (f.kind === 'cell' && f.columnId === 'bp') answers[f.path] = `${110 + (i % 20)}/${70 + (i % 15)}`;
    else answers[f.path] = i % 2 ? 'Schwindel, Herzklopfen und Benommenheit' : 'keine';
  });
  return answers;
}
