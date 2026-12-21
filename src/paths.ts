// URL paths of the app's own pages. Questionnaires and bundles live next to them at /<id>,
// which is why these names are reserved (RESERVED_IDS in core/validate.ts).
import { COLLECTION_PATH } from './core/collections';

export const PATHS = {
  home: '/',
  profile: '/me',
  compose: '/compose',
  /** For practices: the answers of a received PDF as a table. */
  read: '/read',
  about: '/about',
  imprint: '/impressum',
  privacy: '/datenschutz',
  /** /c#… opens a practice link, /c/<id> shows the stored collection. */
  collections: `/${COLLECTION_PATH}`,
} as const;

/** Last path segment of a questionnaire's information page: /<form>/info. */
export const INFO_SEGMENT = 'info';

/** "My details", returning to `next` afterwards. */
export const profileHref = (next: string) => `${PATHS.profile}?next=${encodeURIComponent(next)}`;

/** Information page of a questionnaire, returning to `back` afterwards. */
export const infoHref = (formId: string, back: string) => `/${formId}/${INFO_SEGMENT}?next=${encodeURIComponent(back)}`;

/**
 * The page to go back to, as named by a `next` parameter. Only a path of this site is taken:
 * "//example.org" and "/\example.org" look like paths and lead elsewhere, so a prepared link
 * could turn "Back" into a way off the site.
 */
export const backPath = (next: string | null, fallback: string) =>
  next && /^\/(?![/\\])/.test(next) && !/[\u0000-\u001f]/.test(next) ? next : fallback;
