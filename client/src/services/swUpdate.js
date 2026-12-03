import { RELOCK_AFTER_MS } from './deviceUnlock';

// How a new release reaches the installed app (see UpdatePrompt.jsx):
// - The service worker checks for a new build on launch, and again when the
//   app comes back to the foreground, at most every UPDATE_CHECK_MS. iOS keeps
//   home-screen apps alive for days, so a launch-only check isn't enough.
// - A downloaded build is applied quietly when the app returns after being
//   away for more than APPLY_AFTER_AWAY_MS (the same threshold as the Face ID
//   relock), or on the next real launch. Until then a small "Update available"
//   pill lets the user reload whenever they like. It never reloads mid-use.
export const UPDATE_CHECK_MS = 30 * 60 * 1000;
export const APPLY_AFTER_AWAY_MS = RELOCK_AFTER_MS;

/** Apply a waiting build now? Only on return from a long enough absence. */
export function shouldApplyUpdate({ needRefresh, awayMs }) {
  return Boolean(needRefresh) && awayMs > APPLY_AFTER_AWAY_MS;
}

/** Ask the server for a new build now? Rate limited, and not while offline. */
export function shouldCheckForUpdate({ sinceLastCheckMs, online }) {
  return online !== false && sinceLastCheckMs >= UPDATE_CHECK_MS;
}
