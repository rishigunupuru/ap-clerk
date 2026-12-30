"use client";
/** The list of parts on this page. It marks the part being read and stays in view on wide screens. */
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";

export function PageNav({ parts }: { parts: { id: string; title: string }[] }) {
  const [current, setCurrent] = useState(parts[0].id);

  useEffect(() => {
    // A part counts as "being read" while it crosses a line a quarter of the way down the window.
    const watcher = new IntersectionObserver((changes) => {
      const entered = changes.find((change) => change.isIntersecting);
      if (entered) setCurrent(entered.target.id);
    }, { rootMargin: "-25% 0px -75% 0px" });
    for (const { id } of parts) watcher.observe(document.getElementById(id)!);
    return () => watcher.disconnect();
  }, [parts]);

  return (
    <Card className="p-2">
      <nav aria-label="On this page">
        <p className="px-2 pt-1 pb-1.5 text-xs text-ink-faint">On this page</p>
        <ul className="grid gap-0.5 max-xl:grid-cols-2">
          {parts.map(({ id, title }) => (
            <li key={id}>
              <a href={`#${id}`} aria-current={id === current ? "location" : undefined}
                className="flex min-h-7 items-center rounded-md px-2 py-1 text-ink-soft hover:bg-paper hover:text-ink max-lg:min-h-10 xl:aria-[current]:bg-desk xl:aria-[current]:font-medium xl:aria-[current]:text-ink">
                {title}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </Card>
  );
}
