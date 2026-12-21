// A QR code of a link, made on the device: the link of a practice holds everything in the part
// after '#', and handing it to a QR service on the web would give that away.
import { encode } from 'uqr';

/** White margin around the code, in modules; scanners need four. */
export const QUIET_ZONE = 4;

/** The squares of a QR code, row by row; true is dark. */
export type QrModules = boolean[][];

/**
 * The code for `text`, or undefined when the text is too long for one. Medium error correction
 * (a code still reads when 15 % of it are damaged) suits print; a long text gets the low
 * level, which holds more.
 */
export function qrModules(text: string): QrModules | undefined {
  for (const ecc of ['M', 'L'] as const) {
    try {
      const { data, size } = encode(text, { ecc, border: 0 });
      // uqr addresses a module as data[x][y]; here a row comes first, as it is drawn.
      return Array.from({ length: size }, (_, y) => Array.from({ length: size }, (_, x) => data[x][y]));
    } catch {
      /* too long for this level */
    }
  }
  return undefined;
}

/** Side length of the picture in modules, margin included. */
export const qrSize = (modules: QrModules) => modules.length + 2 * QUIET_ZONE;

/** The dark squares as an SVG path, in module units; neighbours in a row are one rectangle. */
export function qrPath(modules: QrModules): string {
  const parts: string[] = [];
  modules.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (!row[x]) continue;
      let width = 1;
      while (row[x + width]) width++;
      parts.push(`M${x + QUIET_ZONE} ${y + QUIET_ZONE}h${width}v1h-${width}z`);
      x += width;
    }
  });
  return parts.join('');
}
