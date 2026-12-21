// Sizes and colours shared by everything the app draws into a PDF.
import { rgb } from 'pdf-lib';

/** Page size of generated pages (report, cover page), in PDF points. */
export const A4 = { width: 595.28, height: 841.89 };
/** Margin of generated pages. */
export const MARGIN = 56;

/** Answers and marks: blue like a pen, so they stand out from the printed form. */
export const INK = rgb(0.05, 0.2, 0.6);
export const BLACK = rgb(0, 0, 0);
/** Secondary text: instructions, the name and date block. */
export const GREY = rgb(0.3, 0.3, 0.3);
/** The small footer line at the bottom of a page. */
export const FOOTER_GREY = rgb(0.45, 0.45, 0.45);
