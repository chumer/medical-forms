declare module 'virtual:catalog' {
  import type { BundleSpec, FormSpec, TemplateMap } from './core/types';
  export const showUncleared: boolean;
  export const review: boolean;
  export const forms: FormSpec[];
  export const bundles: BundleSpec[];
  /** Key: "<formId>/<lang>". */
  export const templates: Record<string, { url: string; map: TemplateMap }>;
}
