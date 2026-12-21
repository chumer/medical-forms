// What every page is built from: the context pages receive, in-app links and the common page head.
import { withBase } from '../base';
import type { Lang } from '../core/types';
import { h } from './dom';
import { askConfirm, type DialogLabels } from './inputs';

export interface PageContext {
  /** Language of the app's own texts. Questionnaires are shown in an official edition (see editionFor). */
  lang: Lang;
  /** Go to a path inside the app without loading a new document. */
  go: (path: string) => void;
}

type Child = Node | string | null;

/** A link that navigates inside the app; `href` is an app path (see base.ts). */
export const link = (ctx: PageContext, href: string, attrs: Record<string, string>, ...children: Child[]) =>
  h('a', { href: withBase(href), ...attrs, onclick: (e: Event) => { e.preventDefault(); ctx.go(href); } }, ...children);

export interface PageHead {
  back?: { href: string; label: string };
  /** Short remark next to the back link, e.g. "Fragebogen 2 von 5". */
  note?: string;
  title: string;
  /** Element at the right of the title, e.g. a "copy link" button. */
  action?: Node | null;
  /** Lead paragraph below the title. */
  sub?: string | null;
}

/**
 * The same head on every page, so nothing jumps while navigating:
 * a back line (kept even when empty), the title, an optional action on the right.
 */
export function pageHead(ctx: PageContext, o: PageHead) {
  return h('header', { class: 'page-head' },
    h('nav', { class: 'crumbs' },
      o.back ? link(ctx, o.back.href, {}, `← ${o.back.label}`) : null,
      o.back && o.note ? ' · ' : null,
      o.note ?? null),
    h('div', { class: 'title-row' }, h('h1', {}, o.title), o.action ?? null),
    o.sub ? h('p', { class: 'lead' }, o.sub) : null);
}

/** A line for the outcome of an action ("PDF heruntergeladen."); screen readers announce changes. */
export const statusLine = () => h('p', { class: 'muted small', role: 'status' });

/** A click handler that asks before it acts; the question and the button are in the app language. */
export const confirmed = (L: DialogLabels, question: string, confirmLabel: string, action: () => void) =>
  async () => { if (await askConfirm(L, question, confirmLabel)) action(); };
