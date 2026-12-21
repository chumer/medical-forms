// Unicode fonts for scripts and tests (the browser fetches the same files as assets).
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { UnicodeFonts } from '../src/pdf/fonts';

const require = createRequire(import.meta.url);
const read = (name: string) => async () => new Uint8Array(readFileSync(require.resolve(`dejavu-fonts-ttf/ttf/${name}`)));
export const fonts: UnicodeFonts = { regular: read('DejaVuSans.ttf'), bold: read('DejaVuSans-Bold.ttf') };
