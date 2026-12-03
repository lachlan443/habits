import { describe, it, expect } from 'vitest';
import { shouldApplyUpdate, shouldCheckForUpdate, APPLY_AFTER_AWAY_MS, UPDATE_CHECK_MS } from '../swUpdate';

describe('shouldApplyUpdate', () => {
  it('applies a waiting build when the app returns after a long absence', () => {
    expect(shouldApplyUpdate({ needRefresh: true, awayMs: APPLY_AFTER_AWAY_MS + 1 })).toBe(true);
  });

  it('never reloads after a short switch away (e.g. to copy a password)', () => {
    expect(shouldApplyUpdate({ needRefresh: true, awayMs: 10 * 1000 })).toBe(false);
    expect(shouldApplyUpdate({ needRefresh: true, awayMs: 0 })).toBe(false);
  });

  it('does nothing without a waiting build', () => {
    expect(shouldApplyUpdate({ needRefresh: false, awayMs: APPLY_AFTER_AWAY_MS * 10 })).toBe(false);
  });
});

describe('shouldCheckForUpdate', () => {
  it('checks once the interval has passed', () => {
    expect(shouldCheckForUpdate({ sinceLastCheckMs: UPDATE_CHECK_MS, online: true })).toBe(true);
  });

  it('is rate limited', () => {
    expect(shouldCheckForUpdate({ sinceLastCheckMs: UPDATE_CHECK_MS - 1, online: true })).toBe(false);
  });

  it('skips the check while offline', () => {
    expect(shouldCheckForUpdate({ sinceLastCheckMs: UPDATE_CHECK_MS * 2, online: false })).toBe(false);
  });
});
