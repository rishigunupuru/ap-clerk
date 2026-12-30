"use client";
/** The dark sidebar on wide screens. Phones and tablets show the same contents in MobileMenu. */
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Icon } from "@/components/icons";
import { CONTROLS, DEMO_NOTE, placeOf, WORK, type NavLink } from "./nav-links";
import { useShell } from "./shell-state";

export function Sidebar() {
  return (
    <aside className="hidden bg-side lg:block">
      <div className="sticky top-0 h-dvh"><SidebarContents /></div>
    </aside>
  );
}

interface SidebarContentsProps {
  /** Called when a link is chosen, so the menu on phones can close. */
  onNavigate?: () => void;
  /** Shown above the links. Phones put the invoice search here. */
  children?: ReactNode;
}

export function SidebarContents({ onNavigate, children }: SidebarContentsProps) {
  return (
    <div className="flex h-full flex-col overflow-y-auto bg-side text-side-ink [&_:focus-visible]:outline-side-focus">
      <Link href="/" onClick={onNavigate} className="mx-3 my-2 flex h-9 shrink-0 items-center gap-2.5 rounded-md px-2 text-[0.9375rem] font-semibold tracking-tight text-sheet">
        <Mark /> AP Clerk
      </Link>
      <div className="mx-3 mb-3 flex items-center gap-2.5 rounded-md bg-side-raised p-2">
        <span aria-hidden="true" className="grid size-6 place-items-center rounded bg-side-badge text-xs font-semibold text-sheet">AL</span>
        <p className="leading-4">
          <span className="block font-medium text-sheet">Aurora Labs</span>
          <span className="text-xs text-side-ink-soft">Accounts payable</span>
        </p>
      </div>
      {children}
      <NavList label="Work" links={WORK} onNavigate={onNavigate} />
      <p aria-hidden="true" className="px-5 pt-5 pb-1.5 text-xs text-side-ink-soft">Controls</p>
      <NavList label="Controls" links={CONTROLS} onNavigate={onNavigate} />
      <p className="mt-auto px-5 pt-6 pb-5 text-xs leading-[1.125rem] text-side-ink-soft">{DEMO_NOTE}</p>
    </div>
  );
}

function NavList({ label, links, onNavigate }: { label: string; links: NavLink[]; onNavigate?: () => void }) {
  const current = placeOf(usePathname());
  const { waiting } = useShell();
  return (
    <nav aria-label={label} className="grid shrink-0 gap-0.5 px-3">
      {links.map((link) => (
        <Link key={link.href} href={link.href} onClick={onNavigate} aria-current={link === current ? "page" : undefined}
          className="flex h-8 items-center gap-2.5 rounded-md px-2 font-medium hover:bg-side-raised hover:text-sheet aria-[current]:bg-side-current aria-[current]:text-sheet max-lg:h-10">
          <Icon name={link.icon} /> {link.label}
          {link.href === "/invoices" && waiting !== null && waiting > 0 && (
            <span className="ml-auto min-w-5 rounded-full bg-side-badge px-1.5 text-center text-xs leading-[1.125rem] text-sheet tabular-nums">
              {waiting}<span className="sr-only"> {waiting === 1 ? "needs" : "need"} a person</span>
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}

/** The tick an accountant puts beside a figure that agrees. Same drawing as app/icon.svg. */
function Mark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="20" height="20" fill="none">
      <rect width="20" height="20" rx="5" className="fill-side-mark" />
      <path d="M5.5 10.4l3 3 6-6.6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="stroke-sheet" />
    </svg>
  );
}
