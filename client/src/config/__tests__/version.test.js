import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { APP_VERSION } from '../version';

describe('APP_VERSION', () => {
  it('matches the root package.json version', () => {
    const root = JSON.parse(readFileSync(new URL('../../../../package.json', import.meta.url), 'utf8'));
    expect(APP_VERSION).toBe(root.version);
  });
});
