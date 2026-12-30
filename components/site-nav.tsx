"use client";
/** The navigation. Four everyday links, and a "More" menu for the rest. */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type FocusEvent, type KeyboardEvent } from "react";
import { Icon } from "./icons";

const MAIN = [
  { href: "/", label: "Home" },
  { href: "/invoices", label: "Invoices" },
  { href: "/how-it-works", label: "How it works" },
];

const MORE = [
  { href: "/policy", label: "Policy" },
  { href: "/month-end", label: "Month-end" },
  { href: "/scores", label: "Scores" },
  { href: "/fool", label: "Try to fool it" },
];

const ITEM = "flex min-h-12 items-center border-b-2 text-sm";
const CURRENT = "border-accent font-medium text-ink";
const OTHER = "border-transparent text-ink-soft hover:text-ink";

export function SiteNav() {
  const path = usePathname();
  // The pages of one invoice and of one order belong to "Invoices".
  const isCurrent = (href: string) => path === href || (href === "/invoices" && /^\/(runs|orders)\//.test(path));

  return (
    <nav aria-label="Main" className="flex gap-x-5 sm:gap-x-6">
      {MAIN.map(({ href, label }) => (
        <Link key={href} href={href} aria-current={isCurrent(href) ? "page" : undefined} className={`${ITEM} ${isCurrent(href) ? CURRENT : OTHER}`}>
          {label}
        </Link>
      ))}
      <MoreMenu isCurrent={isCurrent} />
    </nav>
  );
}

function MoreMenu({ isCurrent }: { isCurrent: (href: string) => boolean }) {
  const [open, setOpen] = useState(false);

  function closeWhenLeaving(event: FocusEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }
  function closeOnEscape(event: KeyboardEvent) {
    if (event.key === "Escape") setOpen(false);
  }

  return (
    <div className="relative" onBlur={closeWhenLeaving} onKeyDown={closeOnEscape}>
      <button type="button" aria-expanded={open} aria-controls="more-links" onClick={() => setOpen(!open)}
        className={`${ITEM} gap-1 ${MORE.some(({ href }) => isCurrent(href)) ? CURRENT : OTHER}`}>
        More <Icon name="chevron-down" size={14} className={open ? "rotate-180" : ""} />
      </button>
      <ul id="more-links" hidden={!open} className="absolute top-full right-0 z-10 w-44 rounded border border-rule-strong bg-sheet py-1 sm:right-auto sm:left-0">
        {MORE.map(({ href, label }) => (
          <li key={href}>
            <Link href={href} onClick={() => setOpen(false)} aria-current={isCurrent(href) ? "page" : undefined}
              className="flex min-h-10 items-center px-3 text-sm hover:bg-accent-wash">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
