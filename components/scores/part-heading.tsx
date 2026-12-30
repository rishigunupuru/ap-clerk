/** The title above one half of the Accuracy page. */
import type { ReactNode } from "react";

export function PartHeading({ title, children, end }: { title: string; children: ReactNode; end?: string }) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
      <div className="max-w-3xl">
        <h2 className="text-xl font-semibold">{title}</h2>
        <p className="mt-0.5 text-ink-soft">{children}</p>
      </div>
      {end && <p className="text-xs text-ink-faint">{end}</p>}
    </div>
  );
}
