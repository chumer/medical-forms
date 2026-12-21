// Building DOM without a framework: a hyperscript helper, ids for labels, inline icons.

type Child = Node | string | false | null | undefined | Child[];
type Attrs = Record<string, string | number | boolean | EventListener | undefined | null>;

/** Tiny hyperscript helper. on* attributes become event listeners. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = String(v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  append(el, children);
  return el;
}

function append(el: Element, children: Child[]) {
  for (const c of children) {
    if (c === false || c === null || c === undefined) continue;
    if (Array.isArray(c)) append(el, c);
    else el.append(c);
  }
}

let uid = 0;
/** A document-unique id, to connect a label with its control. */
export const nextId = (prefix: string) => `${prefix}-${++uid}`;

const ICONS = {
  check: 'M5 12.5l4.5 4.5L19 7.5',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 8c0-3.3 3.1-5.5 7-5.5s7 2.2 7 5.5',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  share: 'M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6',
  mail: 'M4 6h16v12H4zM4 7l8 6 8-6',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5.5M12 7.6v.1',
  reset: 'M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 4.5v4.5h4.5',
} as const;

const SVG = 'http://www.w3.org/2000/svg';

function svg(viewBox: string, cls: string, ...shapes: [tag: 'path' | 'rect', attrs: Record<string, string>][]): SVGSVGElement {
  const el = document.createElementNS(SVG, 'svg');
  el.setAttribute('viewBox', viewBox);
  el.setAttribute('aria-hidden', 'true');
  el.setAttribute('class', cls);
  for (const [tag, attrs] of shapes) {
    const shape = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attrs)) shape.setAttribute(name, value);
    el.append(shape);
  }
  return el;
}

/** Inline stroke icon (no external assets, CSP-safe). */
export const icon = (name: keyof typeof ICONS) => svg('0 0 24 24', 'icon', ['path', { d: ICONS[name] }]);

/**
 * The mark of the site: a tick in pen blue on a highlighter square (colours in styles.css;
 * public/favicon.svg is the same drawing).
 */
export const logo = () => svg('0 0 32 32', 'logo',
  ['rect', { x: '3.5', y: '6', width: '22', height: '22', rx: '6' }],
  ['path', { d: 'M9 17l5 5L27.5 5.5' }]);
