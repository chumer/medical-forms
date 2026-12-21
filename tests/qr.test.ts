// The QR code of a practice link (made on the device, see src/core/qr.ts).
import { describe, expect, it } from 'vitest';
import { collectionLink } from '../src/core/collections';
import { qrModules, qrPath, qrSize, QUIET_ZONE } from '../src/core/qr';

const link = collectionLink('https://example.org', { title: 'Vor Ihrem Termin', forms: ['phq-9', 'gad-7', 'mbsq'], note: 'Bitte in unser Patientenportal hochladen' });

/** The 7×7 corner mark every QR code has three of: a dark frame, a light ring, a dark 3×3 centre. */
const isFinder = (m: boolean[][], top: number, left: number) =>
  Array.from({ length: 7 }, (_, y) => Array.from({ length: 7 }, (_, x) => {
    const ring = Math.max(Math.abs(x - 3), Math.abs(y - 3));
    return m[top + y][left + x] === (ring !== 2);
  })).flat().every(Boolean);

describe('QR code', () => {
  it('is a square with the three corner marks', () => {
    const m = qrModules(link)!;
    const n = m.length;
    expect(m.every((row) => row.length === n)).toBe(true);
    expect((n - 17) % 4).toBe(0); // 21, 25, 29 … modules
    expect(isFinder(m, 0, 0) && isFinder(m, 0, n - 7) && isFinder(m, n - 7, 0)).toBe(true);
    expect(isFinder(m, n - 7, n - 7)).toBe(false);
    expect(qrSize(m)).toBe(n + 2 * QUIET_ZONE);
  });

  it('is the same every time and differs for another link', () => {
    expect(qrModules(link)).toEqual(qrModules(link));
    expect(qrModules(link)).not.toEqual(qrModules(link + 'x'));
  });

  it('draws every dark square once, inside the margin', () => {
    const m = qrModules(link)!;
    const dark = m.flat().filter(Boolean).length;
    const runs = [...qrPath(m).matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)];
    expect(runs.reduce((sum, run) => sum + Number(run[3]), 0)).toBe(dark);
    for (const [, x, y, width] of runs) {
      expect(Number(x)).toBeGreaterThanOrEqual(QUIET_ZONE);
      expect(Number(y)).toBeGreaterThanOrEqual(QUIET_ZONE);
      expect(Number(x) + Number(width)).toBeLessThanOrEqual(m.length + QUIET_ZONE);
    }
  });

  it('takes the longest link a practice can make from plain text, and gives up on one that cannot fit', () => {
    const long = collectionLink('https://example.org/medical-forms', { title: 'ä'.repeat(120), forms: Array.from({ length: 30 }, (_, i) => `questionnaire-${i}`), note: 'ö'.repeat(200) });
    expect(qrModules(long)).toBeDefined();
    expect(qrModules('x'.repeat(3000))).toBeUndefined();
  });
});
