import * as Linking from "expo-linking";
import { router, usePathname, type Href } from "expo-router";
import { useEffect, useRef } from "react";

import { hrefForShortcut } from "@/lib/android-shortcuts";

/** Cold starts and later launcher intents land on the matching sheet route. */
export function AndroidShortcutRouter() {
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  useEffect(() => {
    let active = true;
    const open = (url: string | null) => {
      const href = hrefForShortcut(url);
      if (!href || pathnameRef.current === href) return;
      router.replace(href as Href);
    };
    void Linking.getInitialURL().then((url) => {
      if (active) open(url);
    });
    const subscription = Linking.addEventListener("url", ({ url }) => open(url));
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return null;
}
