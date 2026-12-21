// The site promises that answers never leave the device. Two things stand behind that promise:
//
//  1. the Content Security Policy below, which makes the browser refuse every request to
//     another host, and
//  2. this check of what gets published. The build fails when code that could send data
//     shows up: in our own files or, after an update, in a library.
//
// The policy cannot do it alone: browsers do not apply it to WebRTC, to DNS look-ups and to
// leaving the page for another address. Those are caught here, by name. This is a tripwire and
// not a proof – code that hides what it does can get past a text search. That is why there
// are only a few libraries, each pinned by its checksum in package-lock.json.
import type { Plugin } from 'vite';

/**
 * The policy of the published pages. `connect-src 'self'` allows fetching our own fonts and
 * PDF templates and nothing else. It is delivered as a <meta> tag because a plain static host
 * sets no headers; `frame-ancestors` and reporting are not available that way.
 */
export const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
].join('; ');

interface Rule {
  what: string;
  pattern: RegExp;
}

/** Not needed anywhere on this site, wherever the code comes from. */
const NEVER: Rule[] = [
  { what: 'XMLHttpRequest', pattern: /\bXMLHttpRequest\b/ },
  { what: 'WebSocket', pattern: /\bWebSocket\b/ },
  { what: 'WebTransport', pattern: /\bWebTransport\b/ },
  { what: 'EventSource', pattern: /\bEventSource\b/ },
  { what: 'sendBeacon', pattern: /\bsendBeacon\b/ },
  { what: 'WebRTC', pattern: /RTCPeerConnection|RTCDataChannel/ },
  { what: 'a worker', pattern: /\bimportScripts\b|\bnew\s+(Shared)?Worker\b|\bserviceWorker\b/ },
  { what: 'window.open', pattern: /\bwindow\s*\.\s*open\b/ },
  { what: 'leaving the page (location = …)', pattern: /\blocation\s*(\.\s*href\s*)?=(?!=)|\blocation\s*\.\s*(assign|replace)\b/ },
  { what: 'a cookie', pattern: /\bdocument\s*\.\s*cookie\b/ },
  { what: 'eval', pattern: /\beval\s*\(/ },
  { what: 'HTML from text (innerHTML …)', pattern: /\b(innerHTML|outerHTML|insertAdjacentHTML)\b|\bdocument\s*\.\s*write/ },
  { what: 'a look-up of another host (dns-prefetch, preconnect …)', pattern: /\b(dns-prefetch|preconnect|prerender)\b/ },
  { what: 'an element that loads from an address', pattern: /createElement\(\s*["'`](script|iframe|frame|img|object|embed|audio|video)["'`]|\bnew\s+Image\b/ },
  { what: 'submitting a form', pattern: /\.\s*(requestSubmit|submit)\s*\(/ },
];

/** Libraries only compute (PDF, fonts, compression): they need neither the page nor the network. */
const NOT_IN_LIBRARIES: Rule[] = [
  { what: 'fetch', pattern: /\bfetch\b/ },
  { what: 'navigator', pattern: /\bnavigator\b/ },
  { what: 'location', pattern: /(?<![.\w$])location\b/ },
  // 'document.x', not the end of a sentence in an error message ("… PDF document. If …")
  { what: 'the document', pattern: /(?<![.\w$])document\s*(\.[A-Za-z_$]|\[)/ },
  { what: 'browser storage', pattern: /\b(localStorage|sessionStorage|indexedDB)\b/ },
  { what: 'postMessage', pattern: /\bpostMessage\b/ },
  { what: 'import()', pattern: /\bimport\s*\(/ },
  { what: 'Function(…)', pattern: /(?<![.\w$])Function\s*\(/ },
];

/** Our own files that fetch – same origin only: fonts and PDF templates. */
const MAY_FETCH = ['src/output.ts'];

/** Findings that were looked at and are harmless. `count` keeps a second one from slipping in. */
const REVIEWED: { module: string; what: string; count: number; why: string }[] = [
  {
    module: '@pdf-lib/fontkit/dist/fontkit.es.js',
    what: 'Function(…)',
    count: 1,
    why: 'Function.prototype.bind for browsers without it; never reached, and the policy forbids it anyway',
  },
];

const isLibrary = (id: string) => id.includes('/node_modules/');

/** "pdf-lib/es/api/PDFDocument.js" or "src/output.ts": a module id without the machine's paths. */
export const moduleName = (id: string) => id.replace(/^\0/, '').replace(/[?#].*$/, '').replace(/^.*\/node_modules\//, '').replace(/^.*\/(?=src\/)/, '');

const count = (code: string, pattern: RegExp) => code.match(new RegExp(pattern.source, 'g'))?.length ?? 0;

/** What one module of the bundle contains that it must not; empty when all is well. */
export function moduleFindings(id: string, code: string): string[] {
  const name = moduleName(id);
  const rules = [...NEVER, ...(isLibrary(id) ? NOT_IN_LIBRARIES : MAY_FETCH.includes(name) ? [] : [NOT_IN_LIBRARIES[0]])];
  return rules.flatMap((rule) => {
    const found = count(code, rule.pattern);
    const reviewed = REVIEWED.find((r) => r.module === name && r.what === rule.what)?.count ?? 0;
    return found > reviewed ? [`${name}: ${rule.what}`] : [];
  });
}

/** The same for a JavaScript file as it is published, whose modules are no longer told apart. */
export const scriptFindings = (file: string, code: string): string[] =>
  NEVER.filter((rule) => rule.pattern.test(code)).map((rule) => `${file}: ${rule.what}`);

/** A published page: the policy is in place and nothing is loaded from elsewhere or written inline. */
export function pageFindings(file: string, html: string, base: string): string[] {
  const found: string[] = [];
  const policy = /<meta http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(html)?.[1];
  if (policy !== CSP) found.push(`${file}: the Content Security Policy is ${policy === undefined ? 'missing' : 'not the expected one'}`);
  for (const [, tag, address] of html.matchAll(/<(script|link|img|iframe|source|video|audio|object|embed)\b[^>]*?\s(?:src|href|data)="([^"]*)"/g)) {
    if (!address.startsWith(base) || address.startsWith('//')) found.push(`${file}: <${tag}> loads ${address}`);
  }
  if (/<script\b(?![^>]*\ssrc=)/.test(html)) found.push(`${file}: inline script`);
  if (/<style\b|\sstyle="/.test(html)) found.push(`${file}: inline style`);
  if (/<[^>]*\son[a-z]+="/.test(html)) found.push(`${file}: inline event handler`);
  if (/http-equiv="refresh"/i.test(html)) found.push(`${file}: redirect`);
  if (/<base\b|<form\b|<iframe\b/.test(html)) found.push(`${file}: <base>, <form> or <iframe>`);
  return found;
}

/** A published style sheet: fonts and pictures come from the site itself. */
export function styleFindings(file: string, css: string): string[] {
  const found: string[] = [];
  for (const [, address] of css.matchAll(/url\(\s*["']?([^"')]+)/g)) {
    if (/^([a-z][a-z0-9+.-]*:)?\/\//i.test(address)) found.push(`${file}: loads ${address}`);
  }
  if (/@import\b/.test(css)) found.push(`${file}: @import`);
  return found;
}

/** Fails the build when a module of the bundle contains something from the lists above. */
export const bundleGuard = (): Plugin => ({
  name: 'bundle-guard',
  apply: 'build',
  generateBundle(_options, bundle) {
    const found: string[] = [];
    for (const file of Object.values(bundle)) {
      if (file.type !== 'chunk') continue;
      for (const [id, module] of Object.entries(file.modules)) found.push(...moduleFindings(id, module.code ?? ''));
    }
    if (found.length) this.error(`code that could send data or load from elsewhere (see scripts/bundle-guard.ts):\n  ${[...new Set(found)].join('\n  ')}`);
  },
});
