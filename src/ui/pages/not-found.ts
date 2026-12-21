import { STRINGS } from '../../i18n';
import { PATHS } from '../../paths';
import { h } from '../dom';
import { pageHead, type PageContext } from '../page';

export function notFoundPage(ctx: PageContext) {
  const S = STRINGS[ctx.lang];
  return h('main', {}, pageHead(ctx, { back: { href: PATHS.home, label: S.home }, title: S.notFound }));
}

/** A /c/<id> path whose collection is not stored on this device (the link was opened elsewhere). */
export function collectionMissingPage(ctx: PageContext) {
  const S = STRINGS[ctx.lang];
  return h('main', {},
    pageHead(ctx, { back: { href: PATHS.home, label: S.home }, title: S.collectionMissing, sub: S.collectionMissingHint }));
}
