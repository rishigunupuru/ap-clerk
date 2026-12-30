/** The places in the app: used by the sidebar, the menu on phones and the breadcrumb. */
import type { IconName } from "@/components/icons";

export interface NavLink { href: string; label: string; icon: IconName }

export const DEMO_NOTE = "Demo company. Simulated people. A person still releases every payment.";

export const WORK: NavLink[] = [
  { href: "/", label: "Overview", icon: "overview" },
  { href: "/invoices", label: "Invoices", icon: "file" },
  { href: "/orders", label: "Orders and deliveries", icon: "package" },
  { href: "/month-end", label: "Month-end", icon: "calendar" },
  { href: "/time-saved", label: "Time saved", icon: "clock" },
];

export const CONTROLS: NavLink[] = [
  { href: "/policy", label: "Policy", icon: "rules" },
  { href: "/how-it-works", label: "How it works", icon: "book" },
  { href: "/scores", label: "Accuracy", icon: "target" },
  { href: "/fool", label: "Try to fool it", icon: "shield" },
];

/** The place a page belongs to. One invoice, at /runs/…, belongs to Invoices. */
export function placeOf(path: string): NavLink | undefined {
  const start = path.startsWith("/runs/") ? "/invoices" : `/${path.split("/")[1]}`;
  return [...WORK, ...CONTROLS].find(({ href }) => href === start);
}
