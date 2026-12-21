// The site may be served below a path, e.g. https://example.github.io/medical-forms/ (Vite's
// `base`; set with BASE_PATH when building, see vite.config.ts). Inside the app every path is
// written without it ("/phq-9"); only the address bar and the href of links carry it.
const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

/** An app path as it appears in the address bar: "/phq-9" → "/medical-forms/phq-9". */
export const withBase = (path: string) => BASE + path;

/** The app path of the current address, without a trailing slash: "/medical-forms/phq-9/" → "/phq-9". */
export function appPath(): string {
  const path = location.pathname.startsWith(BASE) ? location.pathname.slice(BASE.length) : location.pathname;
  return path.replace(/\/+$/, '') || '/';
}

/** Full address of an app path, for links that are copied or sent. */
export const absoluteUrl = (path: string) => location.origin + withBase(path);
