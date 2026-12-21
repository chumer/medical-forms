// Legal notice (/impressum) and privacy policy (/datenschutz); the texts are in src/legal.ts.
import { STRINGS } from '../../i18n';
import { imprint, missingSiteData, privacy, type Block } from '../../legal';
import { PATHS } from '../../paths';
import { SITE } from '../../site';
import { h } from '../dom';
import { pageHead, type PageContext } from '../page';

export const imprintPage = (ctx: PageContext) => legalPage(ctx, STRINGS[ctx.lang].imprint, imprint(ctx.lang, SITE));
export const privacyPage = (ctx: PageContext) => legalPage(ctx, STRINGS[ctx.lang].privacy, privacy(ctx.lang, SITE));

function legalPage(ctx: PageContext, title: string, blocks: Block[]): HTMLElement {
  const S = STRINGS[ctx.lang];
  const missing = missingSiteData(SITE);
  return h('main', { class: 'legal' },
    pageHead(ctx, { back: { href: PATHS.home, label: S.home }, title }),
    missing.length ? h('p', { class: 'notice warn' }, S.legalIncomplete(missing.join(', '))) : null,
    ...blocks.map(renderBlock));
}

function renderBlock(block: Block): HTMLElement {
  if ('h' in block) return h('h2', {}, block.h);
  if ('p' in block) return h('p', {}, block.p);
  if ('ul' in block) return h('ul', {}, ...block.ul.map((item) => h('li', {}, item)));
  // An address: lines separated by line breaks.
  return h('p', { class: 'lines' }, ...block.lines.flatMap((line, i) => (i ? [h('br', {}), line] : [line])));
}
