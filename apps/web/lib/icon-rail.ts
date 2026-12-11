export const RAIL_STORAGE_KEY = "ironmacro.icon-rail";

export type RailId = "command" | "train" | "fuel" | "physique" | "settings";

export interface RailLink {
  href: string;
  label: string;
}

export interface RailItem {
  id: RailId;
  label: string;
  hint: string;
  href: string;
  links: readonly RailLink[];
}

export const RAIL_ITEMS: readonly RailItem[] = [
  {
    id: "command",
    label: "Command",
    hint: "Bento Dashboard",
    href: "/",
    links: [{ href: "/", label: "Bento Dashboard" }],
  },
  {
    id: "train",
    label: "Train",
    hint: "Workout Logger & 12-Week Programs",
    href: "/workout",
    links: [
      { href: "/workout", label: "Workout Logger" },
      { href: "/analytics#programs", label: "12-Week Programs" },
    ],
  },
  {
    id: "fuel",
    label: "Fuel",
    hint: "Batch Prep Grid, Meals & Grocery List",
    href: "/dashboard",
    links: [
      { href: "/dashboard", label: "Batch Prep Grid" },
      { href: "/macros", label: "Meals" },
      { href: "/grocery", label: "Grocery List" },
    ],
  },
  {
    id: "physique",
    label: "Physique",
    hint: "Body Measurements & Heatmap",
    href: "/#physique",
    links: [
      { href: "/#physique", label: "Body Measurements" },
      { href: "/analytics#heatmap", label: "Heatmap" },
    ],
  },
  {
    id: "settings",
    label: "Settings",
    hint: "Profile, Tutorials & Export",
    href: "/onboarding",
    links: [
      { href: "/onboarding", label: "Profile" },
      { href: "/#tutorials", label: "Tutorials" },
      { href: "/workout#telemetry-export", label: "Export" },
    ],
  },
];

export function activeRailId(pathname: string, hash: string): RailId | null {
  const fragment = hash.replace(/^#/, "");
  if (
    fragment === "tutorials" ||
    fragment === "telemetry-export" ||
    pathname === "/onboarding" ||
    pathname === "/login" ||
    pathname === "/register" ||
    pathname.startsWith("/reset-password")
  ) {
    return "settings";
  }
  if (fragment === "physique" || fragment === "heatmap") return "physique";
  if (fragment === "programs") return "train";
  if (pathname === "/analytics") return "physique";
  if (pathname === "/workout" || pathname === "/loader") return "train";
  if (
    pathname === "/dashboard" ||
    pathname === "/macros" ||
    pathname === "/grocery" ||
    pathname === "/recipes" ||
    pathname === "/search"
  ) {
    return "fuel";
  }
  if (pathname === "/") return "command";
  return null;
}

export function railLinkCurrent(href: string, pathname: string, hash: string): boolean {
  const [path, fragment = ""] = href.split("#");
  if (path !== pathname) return false;
  return fragment === hash.replace(/^#/, "");
}
