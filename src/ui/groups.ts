// Sets of questionnaires that are filled in together and become one PDF.
import { forms } from '../catalog';
import { COLLECTION_PATH, type Collection } from '../core/collections';
import { tr } from '../core/model';
import type { BundleSpec, FormSpec, Lang } from '../core/types';
import { STRINGS } from '../i18n';
import { deleteCollection } from '../storage';

/** A curated bundle (/<bundle>) or a collection received from a practice (/c/<id>). */
export interface Group {
  path: string;
  title: string;
  description?: string;
  forms: FormSpec[];
  /** Ids from the link that this site does not offer (any more). */
  missing: string[];
  /** The practice's words on how it wants the PDF back, from its link. */
  note?: string;
  fromPractice?: boolean;
  /** Removes the group from this device; only collections can be removed. */
  onRemove?: () => void;
}

const offered = (ids: string[]) => ids.filter((id) => forms.has(id)).map((id) => forms.get(id)!);

export function bundleGroup(bundle: BundleSpec, lang: Lang): Group {
  return {
    path: `/${bundle.id}`,
    title: tr(bundle.title, lang),
    description: bundle.description ? tr(bundle.description, lang) : undefined,
    forms: offered(bundle.forms),
    missing: [],
  };
}

export function collectionGroup(collection: Collection, lang: Lang): Group {
  return {
    path: `/${COLLECTION_PATH}/${collection.id}`,
    title: collection.title || STRINGS[lang].practiceCollection,
    forms: offered(collection.forms),
    missing: collection.forms.filter((id) => !forms.has(id)),
    note: collection.note,
    fromPractice: true,
    onRemove: () => deleteCollection(collection.id),
  };
}
