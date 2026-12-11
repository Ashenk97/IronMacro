"use client";

import { brand } from "@ironmacro/config";
import {
  Dumbbell,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  PersonStanding,
  Settings,
  UserRound,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { BrandMark } from "@/components/brand-mark";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { buttonVariants } from "@/components/ui/button-variants";
import {
  RAIL_ITEMS,
  RAIL_STORAGE_KEY,
  activeRailId,
  railLinkCurrent,
  type RailId,
  type RailItem,
} from "@/lib/icon-rail";
import { signOut } from "@/lib/supabase/auth-actions";
import { cn } from "cn";

const ICONS: Record<RailId, LucideIcon> = {
  command: LayoutDashboard,
  train: Dumbbell,
  fuel: UtensilsCrossed,
  physique: PersonStanding,
  settings: Settings,
};

export function IconRail({ email }: { email: string | null }) {
  const pathname = usePathname();
  const [hash, rememberHash] = useLocationHash();
  const [expanded, setExpanded] = useState(false);
  const active = activeRailId(pathname, hash);

  useEffect(() => {
    setExpanded(window.localStorage.getItem(RAIL_STORAGE_KEY) === "expanded");
  }, []);

  function toggle() {
    setExpanded((current) => {
      const next = !current;
      window.localStorage.setItem(RAIL_STORAGE_KEY, next ? "expanded" : "collapsed");
      return next;
    });
  }

  return (
    <aside
      className={cn(
        "sticky top-0 z-30 flex h-svh shrink-0 flex-col border-r border-zinc-900 bg-black",
        expanded ? "w-72" : "w-16",
      )}
    >
      <div className="flex h-12 shrink-0 items-center border-b border-zinc-900 px-3">
        <Link
          href="/"
          aria-label={brand.name}
          className={cn("flex min-w-0 items-center gap-2 text-foreground", expanded ? "" : "mx-auto")}
        >
          <BrandMark variant="monogram" className="h-7" />
          {expanded ? <span className="truncate text-sm font-semibold tracking-tight">{brand.name}</span> : null}
        </Link>
      </div>

      <nav aria-label="Sections" className={cn("flex flex-1 flex-col gap-1 px-2 py-3", expanded && "overflow-y-auto")}>
        {RAIL_ITEMS.map((item) => (
          <RailButton
            key={item.id}
            item={item}
            active={active === item.id}
            expanded={expanded}
            pathname={pathname}
            hash={hash}
            onNavigate={rememberHash}
          />
        ))}
      </nav>

      <div className="mt-auto flex flex-col gap-2 border-t border-zinc-900 p-2">
        {expanded ? <ThemeSwitcher /> : null}
        <AccountControl email={email} expanded={expanded} />
        <button
          type="button"
          onClick={toggle}
          aria-expanded={expanded}
          aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-md text-zinc-500 hover:bg-zinc-950 hover:text-zinc-100"
        >
          {expanded ? <PanelLeftClose strokeWidth={1.5} className="size-5" /> : <PanelLeftOpen strokeWidth={1.5} className="size-5" />}
          {expanded ? <span className="text-xs tracking-wide">Collapse</span> : null}
        </button>
      </div>
    </aside>
  );
}

function RailButton({
  item,
  active,
  expanded,
  pathname,
  hash,
  onNavigate,
}: {
  item: RailItem;
  active: boolean;
  expanded: boolean;
  pathname: string;
  hash: string;
  onNavigate: (href: string) => void;
}) {
  const Icon = ICONS[item.id];
  return (
    <div className="group relative">
        <Link
          href={item.href}
          aria-label={item.label}
          aria-current={active ? "page" : undefined}
          title={expanded ? undefined : item.label}
          onClick={() => onNavigate(item.href)}
        className={cn(
          "flex h-10 items-center gap-3 rounded-md px-2.5 text-zinc-500 hover:bg-zinc-950 hover:text-zinc-100",
          expanded ? "w-full" : "justify-center px-0",
          active && "bg-zinc-950 text-zinc-100",
        )}
      >
        <Icon strokeWidth={1.5} className="size-5 shrink-0" aria-hidden />
        {expanded ? <span className="truncate text-sm">{item.label}</span> : null}
        {active ? <span className="sr-only">Current</span> : null}
      </Link>
      {expanded ? (
        <ul className="mt-1 mb-2 flex flex-col gap-0.5 pl-10">
          {item.links.map((link) => (
            <li key={link.href}>
                <Link
                href={link.href}
                onClick={() => onNavigate(link.href)}
                aria-current={railLinkCurrent(link.href, pathname, hash) ? "page" : undefined}
                className="block truncate rounded-md px-2 py-1 text-xs text-zinc-500 hover:bg-zinc-950 hover:text-zinc-100 aria-[current=page]:text-zinc-100"
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div
          role="tooltip"
          className="pointer-events-none invisible absolute top-0 left-full z-50 ml-2 w-56 rounded-md border border-zinc-900 bg-black p-3 opacity-0 group-hover:pointer-events-auto group-hover:visible group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:visible group-focus-within:opacity-100"
        >
          <p className="text-sm font-medium text-zinc-100">{item.label}</p>
          <p className="mt-1 text-xs text-zinc-500">{item.hint}</p>
          <ul className="mt-2 flex flex-col gap-1">
            {item.links.map((link) => (
              <li key={link.href}>
                <Link href={link.href} onClick={() => onNavigate(link.href)} className="text-xs text-zinc-300 hover:text-zinc-100">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function AccountControl({ email, expanded }: { email: string | null; expanded: boolean }) {
  const body = email ? (
    <div className="flex flex-col gap-2">
      <p className="truncate text-xs text-zinc-400">{email}</p>
      <form action={signOut}>
        <button type="submit" className={buttonVariants({ variant: "outline", size: "sm" })}>
          Sign out
        </button>
      </form>
    </div>
  ) : (
    <Link href="/login" className={buttonVariants({ size: "sm" })}>
      Sign in
    </Link>
  );

  if (expanded) return <div className="px-1">{body}</div>;

  return (
    <div className="group relative flex justify-center">
      <Link
        href={email ? "/onboarding" : "/login"}
        aria-label={email ? "Profile" : "Sign in"}
        className="inline-flex size-10 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-950 hover:text-zinc-100"
      >
        <UserRound strokeWidth={1.5} className="size-5" aria-hidden />
      </Link>
      <div className="pointer-events-none invisible absolute bottom-0 left-full z-50 ml-2 w-56 rounded-md border border-zinc-900 bg-black p-3 opacity-0 group-hover:pointer-events-auto group-hover:visible group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:visible group-focus-within:opacity-100">
        {body}
      </div>
    </div>
  );
}

function useLocationHash(): [string, (href: string) => void] {
  const pathname = usePathname();
  const [hash, setHash] = useState("");

  useEffect(() => {
    const read = () => setHash(window.location.hash.replace(/^#/, ""));
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [pathname]);

  function remember(href: string) {
    setHash((href.split("#")[1] ?? "").replace(/^#/, ""));
  }

  return [hash, remember];
}
