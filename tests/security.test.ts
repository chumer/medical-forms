// What stands behind "nothing leaves your device": the check of the published code, and the
// places where the app takes in something it did not write itself (a link, a backup file).
import { beforeEach, describe, expect, it } from 'vitest';
import { CSP, moduleFindings, pageFindings, scriptFindings, styleFindings } from '../scripts/bundle-guard';
import { backPath } from '../src/paths';
import { exportAll, importAll } from '../src/storage';

const LIBRARY = '/repo/node_modules/some-lib/index.js';
const OWN = '/repo/src/ui/send.ts';

describe('check of the published code', () => {
  it('accepts code that only computes', () => {
    expect(moduleFindings(LIBRARY, 'export const double = (n) => n * 2; s.window[0] = 1; e.document = d; if (e.location === 1) e.fetched = true;')).toEqual([]);
    expect(moduleFindings(LIBRARY, 'throw new Error("page is from a different PDF document. If you want to copy it …")')).toEqual([]);
  });

  it.each([
    ['fetch("https://example.org/?" + data)', 'fetch'],
    ['new XMLHttpRequest()', 'XMLHttpRequest'],
    ['new WebSocket("wss://example.org")', 'WebSocket'],
    ['navigator.sendBeacon("https://example.org", data)', 'sendBeacon'],
    ['new RTCPeerConnection({ iceServers })', 'WebRTC'],
    ['location.href = "https://example.org/?" + data', 'leaving the page (location = …)'],
    ['location = url', 'leaving the page (location = …)'],
    ['window.location = url', 'leaving the page (location = …)'],
    ['window.open(url)', 'window.open'],
    ['new Image().src = url', 'an element that loads from an address'],
    ['document.createElement("script")', 'an element that loads from an address'],
    ['link.rel = "dns-prefetch"', 'a look-up of another host (dns-prefetch, preconnect …)'],
    ['el.innerHTML = text', 'HTML from text (innerHTML …)'],
    ['localStorage.getItem("mf:v1:profile")', 'browser storage'],
    ['document.querySelector("input").value', 'the document'],
    ['Function("return this")()', 'Function(…)'],
  ])('finds %s in a library', (code, what) => {
    expect(moduleFindings(LIBRARY, code)).toContain(`some-lib/index.js: ${what}`);
  });

  it('lets our own code use the page and its storage, and fetch in one place only', () => {
    expect(moduleFindings(OWN, 'document.querySelector("h1"); localStorage.getItem(key); if (location.pathname === "/") navigator.share(data);')).toEqual([]);
    expect(moduleFindings(OWN, 'await fetch(url)')).toEqual(['src/ui/send.ts: fetch']);
    expect(moduleFindings('/repo/src/output.ts', 'await fetch(url)')).toEqual([]);
    expect(moduleFindings(OWN, 'new WebSocket(url)')).toEqual(['src/ui/send.ts: WebSocket']);
  });

  it('checks a published script without knowing its modules', () => {
    expect(scriptFindings('assets/a.js', 'const a=1;fetch(u)')).toEqual([]);
    expect(scriptFindings('assets/a.js', 'navigator.sendBeacon(u,d)')).toEqual(['assets/a.js: sendBeacon']);
  });

  const page = (head: string) => `<html><head><meta charset="UTF-8" />\n<meta http-equiv="Content-Security-Policy" content="${CSP}" />${head}</head><body></body></html>`;

  it('accepts a page that loads only from the site', () => {
    const head = '<link rel="icon" href="/medical-forms/favicon.ico" /><meta property="og:image" content="https://example.org/og.png" /><script type="module" crossorigin src="/medical-forms/assets/index.js"></script>';
    expect(pageFindings('index.html', page(head), '/medical-forms/')).toEqual([]);
  });

  it.each([
    ['<script src="https://example.org/a.js"></script>', '<script> loads https://example.org/a.js'],
    ['<script src="//example.org/a.js"></script>', '<script> loads //example.org/a.js'],
    ['<link rel="stylesheet" href="https://example.org/a.css">', '<link> loads https://example.org/a.css'],
    ['<script>send()</script>', 'inline script'],
    ['<meta http-equiv="refresh" content="0; url=https://example.org">', 'redirect'],
  ])('finds %s in a page', (head, what) => {
    expect(pageFindings('index.html', page(head), '/')).toContain(`index.html: ${what}`);
  });

  it('finds a page without the policy, or with another one', () => {
    expect(pageFindings('index.html', '<html></html>', '/')).toEqual(['index.html: the Content Security Policy is missing']);
    expect(pageFindings('index.html', page('').replace("connect-src 'self'", 'connect-src *'), '/')).toEqual(['index.html: the Content Security Policy is not the expected one']);
  });

  it('lets no request leave the site by policy', () => {
    expect(CSP).toContain("default-src 'none'");
    expect(CSP).toContain("connect-src 'self'");
    expect(CSP).toContain("form-action 'none'");
    expect(CSP).not.toMatch(/https?:|\*|unsafe/);
  });

  it('finds a style sheet that loads from elsewhere', () => {
    expect(styleFindings('a.css', '@font-face{src:url(/assets/a.woff2)} .x{background:url("data:image/svg+xml,…")}')).toEqual([]);
    expect(styleFindings('a.css', '.x{background:url(https://example.org/p.png)}')).toEqual(['a.css: loads https://example.org/p.png']);
    expect(styleFindings('a.css', '@import "//example.org/a.css";')).toEqual(['a.css: @import']);
  });
});

describe('the page to go back to (next=…)', () => {
  it('takes a path of this site', () => {
    expect(backPath('/phq-9', '/')).toBe('/phq-9');
    expect(backPath('/c/abc/phq-9?x=1', '/')).toBe('/c/abc/phq-9?x=1');
  });

  it.each(['//example.org', '/\\example.org', 'https://example.org', 'javascript:alert(1)', '/\t/example.org', '', null])('does not take %j', (next) => {
    expect(backPath(next, '/')).toBe('/');
  });
});

describe('restoring a backup', () => {
  const stored = new Map<string, string>();
  beforeEach(() => {
    stored.clear();
    (globalThis as { localStorage?: unknown }).localStorage = new Proxy({
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => void stored.set(key, value),
      removeItem: (key: string) => void stored.delete(key),
    }, { ownKeys: () => [...stored.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) });
  });
  const backup = (data: Record<string, unknown>) => JSON.stringify({ format: 'medicalforms-backup', version: 1, data });
  const answers = { answers: { q1: '2' }, startedAt: '2026-01-01T10:00:00.000Z', updatedAt: '2026-01-02T10:00:00.000Z' };

  it('brings back what a backup holds', () => {
    const data = {
      'mf:v1:profile': { firstName: 'Anna', helped: true },
      'mf:v1:lang': 'de',
      'mf:v1:collections': [{ id: 'a1', title: 'Praxis', forms: ['phq-9'], note: 'Portal' }],
      'mf:v1:answers:phq-9@1': answers,
    };
    importAll(backup(data));
    expect(JSON.parse(exportAll()).data).toEqual(data);
  });

  it.each([
    ['a key of another app', { 'other:key': 'x' }],
    ['an unknown key of ours', { 'mf:v1:unknown': 'x' }],
    ['collections that are no list', { 'mf:v1:collections': { id: 'a1' } }],
    ['an answer that is no text', { 'mf:v1:answers:phq-9@1': { ...answers, answers: { q1: { nested: true } } } }],
    ['answers without a time', { 'mf:v1:answers:phq-9@1': { answers: {} } }],
    ['a language the site does not have', { 'mf:v1:lang': 'xx' }],
  ])('refuses %s and changes nothing', (_name, bad) => {
    expect(() => importAll(backup({ 'mf:v1:profile': { firstName: 'Anna' }, ...bad }))).toThrow('not a backup file');
    expect(stored.size).toBe(0);
  });

  it('refuses a file that is no backup', () => {
    expect(() => importAll('{"format":"something else","data":{}}')).toThrow();
    expect(() => importAll('[]')).toThrow();
    expect(() => importAll('not json')).toThrow();
  });
});
