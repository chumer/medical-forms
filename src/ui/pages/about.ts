import { STRINGS } from '../../i18n';
import { PATHS } from '../../paths';
import { h } from '../dom';
import { feedbackNote, suggestLine } from '../forms';
import { pageHead, type PageContext } from '../page';

export function aboutPage(ctx: PageContext): HTMLElement {
  const S = STRINGS[ctx.lang];
  return h('main', {},
    pageHead(ctx, { back: { href: PATHS.home, label: S.home }, title: S.about, sub: S.mission }),
    ...S.aboutText.map((paragraph) => h('p', {}, paragraph)),
    h('h2', {}, S.features),
    h('ul', { class: 'bullets' }, ...S.featureList.map((feature) => h('li', {}, feature))),
    h('h2', {}, S.principles),
    h('dl', { class: 'facts' }, ...S.principleList.map(([name, text]) => [h('dt', {}, name), h('dd', {}, text)])),
    h('h2', {}, S.goodToKnow),
    h('p', {}, S.howItWorksText),
    h('h2', {}, S.feedbackHeading),
    feedbackNote(S, S.feedbackText),
    h('h2', {}, S.suggestHeading),
    h('p', {}, S.suggestText),
    suggestLine(S));
}
