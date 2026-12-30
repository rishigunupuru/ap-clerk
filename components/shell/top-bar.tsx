"use client";
/** The white bar above every screen: the menu button on phones, where you are, and the invoice search. */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { Icon } from "@/components/icons";
import { InvoiceSearch } from "./invoice-search";
import { MobileMenu } from "./mobile-menu";
import { placeOf } from "./nav-links";
import { useShell } from "./shell-state";

export function TopBar() {
  return (
    <header className="sticky top-0 z-20 flex h-bar items-center gap-2 border-b border-rule bg-sheet px-4 lg:gap-4 lg:px-6">
      <MobileMenu />
      <Breadcrumb />
      <Suspense>
        <InvoiceSearch shortcut className="ml-auto hidden w-70 shrink-0 sm:block" />
      </Suspense>
    </header>
  );
}

function Breadcrumb() {
  const path = usePathname();
  const { pageName } = useShell();
  const place = placeOf(path);
  if (!place) return <Here name="AP Clerk" />;
  if (path === place.href) return <Here name={place.label} />;

  // An order is named by its address. An invoice gets its number from the screen, once that has loaded.
  const name = pageName ?? (path.startsWith("/runs/") ? "Invoice" : decodeURIComponent(path.split("/").at(-1)!));
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5">
      <Link href={place.href} className="whitespace-nowrap text-ink-faint hover:text-ink">{place.label}</Link>
      <Icon name="chevron-right" size={14} className="text-ink-ghost" />
      <Here name={name} />
    </nav>
  );
}

function Here({ name }: { name: string }) {
  return <span aria-current="page" className="min-w-0 truncate font-medium">{name}</span>;
}
