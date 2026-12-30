/** The header and footer shown on every screen. */
import Link from "next/link";
import { SiteNav } from "./site-nav";

const DEMO_NOTE = "Demo company. Simulated people. A person still releases every payment.";

export function SiteHeader() {
  return (
    <header className="border-b border-rule bg-sheet">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-10 px-4 sm:px-8">
        <Link href="/" className="flex min-h-12 items-center gap-2 text-base font-semibold">
          <Mark /> AP Clerk
        </Link>
        <SiteNav />
        <p className="ml-auto hidden text-xs text-ink-soft lg:block">{DEMO_NOTE}</p>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-rule lg:hidden">
      <p className="mx-auto max-w-7xl px-4 py-4 text-xs text-ink-soft sm:px-8">{DEMO_NOTE}</p>
    </footer>
  );
}

/** The tick an auditor puts beside a figure that agrees. Same drawing as app/icon.svg. */
function Mark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" width="22" height="22" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <rect width="32" height="32" rx="5" className="fill-accent" />
      <path d="M6 23.5h20" strokeWidth="2" opacity=".55" className="stroke-sheet" />
      <path d="M9 15.5l5 5.5L24 7.5" strokeWidth="3" className="stroke-sheet" />
    </svg>
  );
}
