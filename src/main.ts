import '@fontsource-variable/atkinson-hyperlegible-next';
import './styles.css';
import { appPath, withBase } from './base';
import { bundles, forms } from './catalog';
import { COLLECTION_PATH, decodeCollection } from './core/collections';
import { isLang, LANGS, type Lang } from './core/types';
import { STRINGS } from './i18n';
import { backPath, INFO_SEGMENT, PATHS, profileHref } from './paths';
import { loadCollections, loadLang, requestPersistence, saveCollection, saveLang } from './storage';
import { h, icon, logo } from './ui/dom';
import { feedbackHref } from './ui/forms';
import { bundleGroup, collectionGroup, type Group } from './ui/groups';
import { link, type PageContext } from './ui/page';
import { aboutPage } from './ui/pages/about';
import { composePage } from './ui/pages/compose';
import { formPage } from './ui/pages/form';
import { groupPage } from './ui/pages/group';
import { homePage } from './ui/pages/home';
import { infoPage } from './ui/pages/info';
import { imprintPage, privacyPage } from './ui/pages/legal';
import { collectionMissingPage, notFoundPage } from './ui/pages/not-found';
import { profilePage } from './ui/pages/profile';
import { readPage } from './ui/pages/read';
import { FINISH_ID, showFinish } from './ui/send';

let lang: Lang = loadLang();
const root = document.getElementById('app')!;

/**
 * Link parameters live in the URL fragment, which browsers never send to a server:
 *   /phq-9#lang=de                   preset the language
 *   /c#t=…&f=dsq-pem,pcfs&n=…         collection composed by a practice (see core/collections.ts)
 * They are stored on this device and then removed from the address bar. Parameters that are
 * not known (any more) are dropped, such as the email address earlier links carried.
 */
function applyLinkParams() {
  if (!location.hash.includes('=')) return;
  if (appPath() === PATHS.collections) {
    const collection = decodeCollection(location.hash);
    if (collection) {
      saveCollection(collection);
      if (collection.lang) setLang(collection.lang);
      history.replaceState(null, '', withBase(`${PATHS.collections}/${collection.id}`));
      return;
    }
  }
  const preset = new URLSearchParams(location.hash.slice(1)).get('lang');
  if (isLang(preset)) setLang(preset);
  history.replaceState(null, '', location.pathname + location.search);
}

function setLang(value: Lang) {
  lang = value;
  saveLang(value);
}

/** A page and, for questionnaires, the bar fixed to the bottom of the window. */
interface View {
  page: HTMLElement;
  bar?: HTMLElement;
}

/** Where a page leads back to: the `next` query parameter if it is a path of this app. */
const nextParam = (fallback: string) => backPath(new URLSearchParams(location.search).get('next'), fallback);

/** Pages with a fixed path. */
const PAGES: Record<string, (ctx: PageContext) => HTMLElement> = {
  [PATHS.profile]: (ctx) => profilePage(ctx, nextParam(PATHS.home)),
  [PATHS.compose]: composePage,
  [PATHS.read]: readPage,
  [PATHS.about]: aboutPage,
  [PATHS.imprint]: imprintPage,
  [PATHS.privacy]: privacyPage,
};

/**
 * Routes. Questionnaire and bundle ids share one namespace with the fixed pages.
 *   /                           home
 *   /me  /compose  /read  /about  /impressum  /datenschutz
 *   /<form>                     a questionnaire
 *   /<form>/info                about that questionnaire
 *   /<bundle>[/<form>]          a curated set and its questionnaires
 *   /c/<collection>[/<form>]    a set received from a practice
 */
function route(ctx: PageContext, segments: string[]): View {
  const [first, second] = segments;
  if (segments.length === 0) return { page: homePage(ctx) };
  if (segments.length === 1 && PAGES[`/${first}`]) return { page: PAGES[`/${first}`](ctx) };

  const form = forms.get(first);
  if (form && segments.length === 1) return formPage(ctx, form);
  if (form && segments.length === 2 && second === INFO_SEGMENT) return { page: infoPage(ctx, form, nextParam(`/${form.id}`)) };

  if (first === COLLECTION_PATH && segments.length >= 2) {
    const collection = loadCollections().find((c) => c.id === second);
    if (!collection) return { page: collectionMissingPage(ctx) };
    return groupRoute(ctx, collectionGroup(collection, ctx.lang), segments.slice(2));
  }
  const bundle = bundles.get(first);
  if (bundle) return groupRoute(ctx, bundleGroup(bundle, ctx.lang), segments.slice(1));
  return { page: notFoundPage(ctx) };
}

/** The overview of a group, or one of its questionnaires. */
function groupRoute(ctx: PageContext, group: Group, rest: string[]): View {
  if (rest.length === 0) return { page: groupPage(ctx, group) };
  const member = rest.length === 1 ? group.forms.find((form) => form.id === rest[0]) : undefined;
  return member ? formPage(ctx, member, group) : { page: notFoundPage(ctx) };
}

function render() {
  const ctx: PageContext = { lang, go };
  const segments = appPath().split('/').filter(Boolean).map(decodeURIComponent);
  const { page, bar } = route(ctx, segments);
  const appName = STRINGS[lang].appName;
  const title = page.querySelector('h1')?.textContent;
  document.documentElement.lang = lang;
  document.title = title && segments.length ? `${title} · ${appName}` : appName;
  document.body.classList.toggle('has-bar', !!bar);
  // The title can take the focus: after a navigation it is where reading continues.
  page.querySelector('h1')?.setAttribute('tabindex', '-1');
  root.replaceChildren(header(ctx), page, footer(ctx), ...(bar ? [bar] : []));
}

/**
 * Put the focus on the page title. Without it the focus would stay on a link that no longer
 * exists: a screen reader would not notice the new page and the keyboard would start at the top.
 */
function focusTitle() {
  root.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true });
}

/** Navigate inside the app. A `#finish` anchor leads to the send section of the target page. */
function go(path: string) {
  const [target, anchor] = path.split('#');
  if (target !== appPath() + location.search) {
    history.pushState(null, '', withBase(target));
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  render();
  if (anchor === FINISH_ID) showFinish();
  else if (anchor) document.getElementById(anchor)?.scrollIntoView();
  else focusTitle();
}

function header(ctx: PageContext) {
  const S = STRINGS[lang];
  const langButton = (l: Lang) => h('button', {
    type: 'button', 'aria-pressed': String(l === lang),
    // The page is drawn again in the other language; the focus returns to the button that was pressed.
    onclick: () => { setLang(l); render(); root.querySelector<HTMLElement>(`.langs button[lang="${l}"]`)?.focus(); },
    lang: l,
  }, l.toUpperCase(), h('span', { class: 'visually-hidden' }, ` – ${STRINGS[l].langNames[l]}`));
  // First stop of the keyboard: jump over the header to the page.
  const skip = h('a', { class: 'skip', href: '#', onclick: (e: Event) => { e.preventDefault(); focusTitle(); } }, S.skipToContent);
  return h('header', { class: 'top' },
    skip,
    h('div', { class: 'top-inner' },
      link(ctx, PATHS.home, { class: 'brand', 'aria-label': S.appName }, logo(), h('span', {}, 'medical', h('b', {}, 'forms'))),
      h('div', { class: 'top-right' },
        link(ctx, profileHref(appPath()), {}, icon('user'), h('span', { class: 'hide-sm' }, S.me)),
        h('div', { class: 'langs', role: 'group', 'aria-label': S.language }, ...LANGS.map(langButton)))));
}

/** The same quiet footer on every page; the legal notice must be reachable from everywhere. */
function footer(ctx: PageContext) {
  const S = STRINGS[lang];
  return h('footer', { class: 'site-foot' },
    h('div', { class: 'site-foot-inner' },
      link(ctx, PATHS.about, {}, S.about),
      link(ctx, PATHS.compose, {}, S.forPractices),
      link(ctx, PATHS.imprint, {}, S.imprint),
      link(ctx, PATHS.privacy, {}, S.privacy),
      h('a', { href: feedbackHref(S) }, S.feedbackShort)));
}

applyLinkParams();
window.addEventListener('popstate', () => { render(); focusTitle(); });
render();
void requestPersistence();

// A page that stayed open while the site was updated asks for program parts that no longer
// exist. Loading the page again gets the current ones; the answers are stored, nothing is lost.
// Not without a connection (the page would be gone), and not twice in a row.
window.addEventListener('vite:preloadError', (event) => {
  const key = 'mf:reloaded';
  const last = Number(sessionStorage.getItem(key) ?? 0);
  if (!navigator.onLine || Date.now() - last < 60_000) return;
  sessionStorage.setItem(key, String(Date.now()));
  event.preventDefault();
  location.reload();
});
