import { useCallback, useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

const UPDATE_CHECK_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes
const MIN_CHECK_GAP_MS = 60 * 1000; // 60 seconds throttle on focus/visibility

function isUserTypingDraft(): boolean {
  const active = document.activeElement;
  if (!active) return false;
  if (active instanceof HTMLTextAreaElement) {
    return active.value.trim().length > 0;
  }
  if (active instanceof HTMLInputElement) {
    return (
      active.type === 'text' &&
      active.value.trim().length > 0 &&
      !active.classList.contains('search-input')
    );
  }
  return false;
}

export function usePwaUpdate() {
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    let hadController = Boolean(navigator.serviceWorker.controller);
    let reloading = false;
    let lastCheckAt = Date.now();
    let swRegistration: ServiceWorkerRegistration | undefined;

    function triggerUpdateCheck() {
      if (!swRegistration) return;
      if (document.visibilityState !== 'visible' || !navigator.onLine) return;
      const now = Date.now();
      if (now - lastCheckAt < MIN_CHECK_GAP_MS) return;
      lastCheckAt = now;
      void swRegistration.update().catch(() => {});
    }

    function handleControllerChange() {
      // Skip the very first Service Worker install; only reload on actual updates
      if (!hadController) {
        hadController = true;
        return;
      }
      if (reloading) return;

      // Avoid interrupting the user mid-sentence when composing a post/reply
      if (isUserTypingDraft()) {
        setUpdateReady(true);
        return;
      }

      reloading = true;
      window.location.reload();
    }

    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);

    registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, registration) {
        swRegistration = registration;
      },
    });

    const intervalId = window.setInterval(triggerUpdateCheck, UPDATE_CHECK_INTERVAL_MS);
    document.addEventListener('visibilitychange', triggerUpdateCheck);
    window.addEventListener('online', triggerUpdateCheck);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', triggerUpdateCheck);
      window.removeEventListener('online', triggerUpdateCheck);
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
    };
  }, []);

  const applyUpdate = useCallback(() => {
    window.location.reload();
  }, []);

  return { updateReady, applyUpdate };
}
