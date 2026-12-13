"use client";

import { useEffect } from "react";

/**
 * Registers the service worker outside SerwistProvider's useState initializer.
 * Playwright blocks service workers, and navigator.serviceWorker.register() then
 * resolves to undefined. Serwist.register() throws on that result, and an
 * unhandled rejection from the provider takes the client tree down.
 */
export function RegisterServiceWorker() {
  useEffect(() => {
    const serwist = window.serwist;
    if (!serwist) return;
    void serwist.register().catch(() => undefined);
  }, []);

  return null;
}
