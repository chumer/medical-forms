import { editionFor, formLangs } from '../../core/model';
import type { FormSpec, Lang, Rights } from '../../core/types';
import { formatDateLong } from '../../core/values';
import { STRINGS, type Strings } from '../../i18n';
import { INFO_SEGMENT } from '../../paths';
import { h, icon } from '../dom';
import { formName, unclearedNotice } from '../forms';
import { link, pageHead, type PageContext } from '../page';

type Child = Node | string | null;

const external = (href: string, label: string) => h('a', { href, target: '_blank', rel: 'noreferrer noopener' }, label, ' ↗');

/**
 * About a questionnaire: its full title, who developed it, where this version comes from and
 * under which rights it is shown. `next` is the page the person came from.
 */
export function infoPage(ctx: PageContext, form: FormSpec, next: string): HTMLElement {
  const { lang } = ctx;
  const S = STRINGS[lang];
  const { lang: formLang, edition } = editionFor(form, lang);
  const { instrument } = form;
  const ownPath = `/${form.id}/${INFO_SEGMENT}`;
  const fact = (label: string, ...value: Child[]) => [h('dt', {}, label), h('dd', {}, ...value)];
  return h('main', {},
    pageHead(ctx, { back: { href: next, label: S.back }, title: formName(form) }),
    h('dl', { class: 'facts' },
      fact(S.infoTitle, h('span', { lang: formLang }, edition.title)),
      fact(S.infoDevelopers, `${instrument.developers} (${instrument.year})`),
      fact(S.infoOriginal, instrument.citation, ' ', instrument.url ? external(instrument.url, S.infoOpen) : null),
      edition.translators ? fact(S.infoTranslation(S.langNames[formLang]), edition.translators) : null,
      fact(S.infoVersion, edition.citation, ' ', external(edition.url, S.infoOpen),
        h('span', { class: 'muted' }, ` · ${S.infoRetrieved(formatDateLong(edition.retrieved, lang))}`)),
      fact(S.rights, rightsText(S, edition.rights, formLang), h('span', { class: 'muted' }, ` · ${edition.rights.holder}`)),
      fact(S.languages, formLangs(form).map((l) => S.langNames[l]).join(', '))),
    unclearedNotice(S, edition),
    h('div', { class: 'actions' },
      link(ctx, next === ownPath ? `/${form.id}` : next, { class: 'btn primary' }, S.fillIn, icon('arrow'))));
}

/** The licence, the rights holder's own statement (quoted in its language), or what is known otherwise. */
function rightsText(S: Strings, rights: Rights, formLang: Lang): Node | string {
  switch (rights.status) {
    case 'open-license': return rights.licenseUrl ? external(rights.licenseUrl, rights.license!) : rights.license!;
    case 'free-to-use-statement': return h('q', { lang: formLang }, rights.statement!);
    case 'permission-granted': return S.rightsGranted;
    default: return S.rightsOpen;
  }
}
