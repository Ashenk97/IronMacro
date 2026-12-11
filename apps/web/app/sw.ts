/// <reference lib="esnext" />
/// <reference lib="webworker" />
import { defaultCache } from "@serwist/turbopack/worker";
import { ExpirationPlugin, NetworkFirst, NetworkOnly, Serwist } from "serwist";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const catalog = new NetworkFirst({
  cacheName: "supabase-reads",
  networkTimeoutSeconds: 3,
  plugins: [
    new ExpirationPlugin({
      maxEntries: 200,
      maxAgeSeconds: 60 * 60 * 24 * 7,
      maxAgeFrom: "last-used",
    }),
  ],
});

const pages = new NetworkFirst({
  cacheName: "pages",
  networkTimeoutSeconds: 3,
  plugins: [
    new ExpirationPlugin({
      maxEntries: 32,
      maxAgeSeconds: 60 * 60 * 24,
      maxAgeFrom: "last-used",
    }),
  ],
});

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    {
      matcher: ({ url }) => isSupabase(url) && url.pathname.startsWith("/auth/"),
      handler: new NetworkOnly(),
    },
    {
      matcher: ({ url, request }) => isSupabase(url) && request.method !== "GET",
      handler: new NetworkOnly(),
    },
    {
      matcher: ({ url, request }) => isSupabase(url) && request.method === "GET",
      handler: catalog,
    },
    {
      matcher: ({ request, sameOrigin }) => sameOrigin && request.mode === "navigate",
      handler: pages,
    },
    ...defaultCache,
  ],
  fallbacks: {
    entries: [
      {
        url: "/~offline",
        matcher({ request }) {
          return request.destination === "document";
        },
      },
    ],
  },
});

function isSupabase(url: URL): boolean {
  return url.hostname.endsWith(".supabase.co") || url.hostname.endsWith(".supabase.in") || url.port === "54321";
}

serwist.addEventListeners();
