/** The top of a screen: its title, one line of facts or explanation, and the main buttons. */
import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/icons";

interface PageHeaderProps {
  title: string;
  /** A StatusPill beside the title. */
  status?: ReactNode;
  /** One sentence under the title. */
  children?: ReactNode;
  /** Short facts under the title, such as the amount and the date. */
  facts?: { label: string; value: ReactNode }[];
  /** Buttons on the right. On phones they go below and share the width. */
  actions?: ReactNode;
  /** Adds a back button for a page about one thing. Small screens have the link at the top instead, unless it leads somewhere else: `always`. */
  back?: { href: string; label: string; always?: boolean };
}

export function PageHeader({ title, status, children, facts, actions, back }: PageHeaderProps) {
  return (
    <div className="mb-4 flex items-start gap-x-6 gap-y-4 max-lg:flex-col lg:mb-5">
      <div className="flex min-w-0 gap-3">
        {back && (
          <Link href={back.href} aria-label={back.label} className={`mt-2 grid size-8 shrink-0 place-items-center rounded-md border border-rule-strong bg-sheet hover:border-ink-ghost hover:bg-sunken max-lg:mt-0 max-lg:size-10 ${back.always ? "" : "max-lg:hidden"}`}>
            <Icon name="chevron-left" className="text-ink-soft" />
          </Link>
        )}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            <h1 className="text-2xl font-semibold wrap-anywhere lg:text-3xl"><bdi>{title}</bdi></h1>
            {status}
          </div>
          {children && <div className="mt-1 max-w-3xl text-base text-ink-soft">{children}</div>}
          {facts && (
            <dl className="mt-1 flex flex-wrap gap-x-5 gap-y-0.5 text-ink-soft">
              {facts.map(({ label, value }) => (
                <div key={label} className="flex gap-1"><dt>{label}</dt><dd className="font-medium text-ink">{value}</dd></div>
              ))}
            </dl>
          )}
        </div>
      </div>
      {actions && <div className="flex shrink-0 gap-2 empty:hidden max-sm:w-full max-sm:*:flex-1 lg:ml-auto lg:pt-1.5">{actions}</div>}
    </div>
  );
}
