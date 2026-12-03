import React, { useState } from 'react';

function RetryButton({ onRetry }) {
  const [busy, setBusy] = useState(false);
  const retry = async () => {
    setBusy(true);
    try {
      await onRetry();
    } finally {
      setBusy(false);
    }
  };
  return (
    <button
      type="button"
      onClick={retry}
      disabled={busy}
      className="h-11 px-6 rounded-xl border-0 bg-brand text-white text-[15px] font-semibold cursor-pointer disabled:opacity-60 disabled:cursor-default hover:bg-brand-hover"
    >
      {busy ? 'Retrying...' : 'Retry'}
    </button>
  );
}

/**
 * Shown in place of a screen's content when loading it failed, so a server
 * that can't be reached never looks like an empty account.
 */
export function ErrorState({ title = "Can't reach the server", message = 'Your habits are safe. Check your connection and try again.', onRetry }) {
  return (
    <div role="alert" className="flex flex-col items-center justify-center text-center gap-3 py-16 px-6">
      <h2 className="m-0 text-lg font-semibold text-ink">{title}</h2>
      <p className="m-0 text-sm text-ink-soft max-w-xs">{message}</p>
      {onRetry && <RetryButton onRetry={onRetry} />}
    </div>
  );
}

/** Full screen for launching the app while the server can't be reached. */
export function OfflineScreen({ onRetry }) {
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  return (
    <div className="flex justify-center items-center min-h-screen">
      <ErrorState
        title={offline ? "You're offline" : "Can't reach the server"}
        message="Your habits will load when you're back online."
        onRetry={onRetry}
      />
    </div>
  );
}

/** Short message after an action failed, e.g. a check-in that didn't save. */
export function Toast({ children }) {
  if (!children) return null;
  return (
    <div
      role="alert"
      className="fixed left-1/2 -translate-x-1/2 bottom-[calc(156px+env(safe-area-inset-bottom))] z-[2000] w-max max-w-[min(90vw,360px)] px-4 py-2.5 rounded-2xl bg-[#1B1B1B] text-white text-sm text-center shadow-lg"
    >
      {children}
    </div>
  );
}
