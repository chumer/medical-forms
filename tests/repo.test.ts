// What must not get into the repository.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../scripts/catalog-dirs';

describe('repository', () => {
  it('keeps registry addresses out of package-lock.json (.npmrc: omit-lockfile-registry-resolved)', () => {
    // A lock file written behind a company mirror names that mirror and fails to install elsewhere.
    const lock = readFileSync(join(ROOT, 'package-lock.json'), 'utf8');
    expect(lock.match(/"resolved": "https?:\/\/(?!registry\.npmjs\.org\/)[^"]*"/g) ?? []).toEqual([]);
  });
});
