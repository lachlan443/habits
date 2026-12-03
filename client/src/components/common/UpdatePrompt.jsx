import React, { useEffect, useRef } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { shouldApplyUpdate, shouldCheckForUpdate } from '../../services/swUpdate';

/**
 * Registers the service worker and brings in new releases the way a native
 * app does: download in the background, switch over when the app comes back
 * after a while (or on next launch), and offer a reload pill meanwhile.
 * The rules live in services/swUpdate.js.
 */
function UpdatePrompt() {
  const registration = useRef(null);
  const lastCheck = useRef(Date.now());
  const hiddenAt = useRef(null);

  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_swUrl, reg) {
      registration.current = reg ?? null;
    }
  });

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt.current = Date.now();
        return;
      }
      const awayMs = hiddenAt.current ? Date.now() - hiddenAt.current : 0;
      hiddenAt.current = null;

      if (shouldApplyUpdate({ needRefresh, awayMs })) {
        updateServiceWorker(true);
        return;
      }
      const sinceLastCheckMs = Date.now() - lastCheck.current;
      if (registration.current && shouldCheckForUpdate({ sinceLastCheckMs, online: navigator.onLine })) {
        lastCheck.current = Date.now();
        registration.current.update().catch(() => { /* offline or server down: try next time */ });
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [needRefresh, updateServiceWorker]);

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      className="fixed left-1/2 -translate-x-1/2 bottom-[calc(96px+env(safe-area-inset-bottom))] z-[1900] flex items-center gap-3 pl-4 pr-1.5 py-1.5 rounded-full bg-[#1B1B1B] text-white text-sm shadow-lg whitespace-nowrap"
    >
      <span>Update available</span>
      <button
        type="button"
        onClick={() => updateServiceWorker(true)}
        className="h-8 px-3.5 rounded-full border-0 bg-white text-[#1B1B1B] text-sm font-semibold cursor-pointer"
      >
        Reload
      </button>
    </div>
  );
}

export default UpdatePrompt;
