// What a build offers; read by the catalog plugin (vite.config.ts) and scripts/postbuild.ts.
//
//   npm run build                          editions cleared for publishing       → dist/
//   VITE_SHOW_UNCLEARED=1 npm run build    everything, uncleared editions marked  → dist/
//   REVIEW_FORMS=phq-9,gad-7 npm run build
//       only the named forms, cleared or not: a preview for a rights holder who is asked for
//       permission. Marked as a preview, hidden from search engines, never the public site.
//                                                                                → dist-review/
const named = (process.env.REVIEW_FORMS ?? '').split(',').map((id) => id.trim()).filter(Boolean);

/** Form ids of a review build; undefined for every other build. */
export const reviewForms: readonly string[] | undefined = named.length ? named : undefined;
export const showUncleared = process.env.VITE_SHOW_UNCLEARED === '1' || !!reviewForms;
export const outDir = reviewForms ? 'dist-review' : 'dist';
/** Whether a form belongs to this build at all (its editions may still be left out as uncleared). */
export const isOffered = (formId: string) => !reviewForms || reviewForms.includes(formId);

/** A review build must name existing forms; a typo would silently produce an empty site. */
export function checkReviewForms(existing: readonly string[]) {
  const unknown = (reviewForms ?? []).filter((id) => !existing.includes(id));
  if (unknown.length) throw new Error(`REVIEW_FORMS names unknown forms: ${unknown.join(', ')}`);
}
