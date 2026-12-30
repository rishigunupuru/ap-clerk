"use client";
/** Tabs with counts, for switching between views of the same thing. Arrow keys move between them. */
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";

interface TabsProps<Key extends string> {
  /** What the tabs choose, for screen readers, e.g. "Filter invoices". */
  label: string;
  tabs: { key: Key; label: string; count?: number }[];
  value: Key;
  onChange: (key: Key) => void;
  /** The id of the TabPanel that these tabs control. */
  panelId: string;
}

export function Tabs<Key extends string>({ label, tabs, value, onChange, panelId }: TabsProps<Key>) {
  const listRef = useRef<HTMLDivElement>(null);
  const counts = tabs.map(({ count }) => count).join();

  // On a phone the open tab can be outside the visible part, for example after "back". This brings it to the middle, and again once the counts make the tabs wider.
  useEffect(() => {
    const list = listRef.current!;
    const open = list.querySelector<HTMLElement>("[aria-selected=true]");
    if (open) list.scrollLeft = open.offsetLeft - (list.clientWidth - open.offsetWidth) / 2;
  }, [value, counts]);

  function moveWithArrows(event: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const at = tabs.findIndex((tab) => tab.key === value);
    const next = tabs[(at + step + tabs.length) % tabs.length];
    onChange(next.key);
    document.getElementById(tabId(panelId, next.key))?.focus();
  }

  return (
    // Scrolls inside itself when a phone is too narrow. The small margin keeps the focus ring visible.
    <div ref={listRef} role="tablist" aria-label={label} onKeyDown={moveWithArrows} className="relative -m-1 flex max-w-full gap-1 overflow-x-auto p-1 [scrollbar-width:none]">
      {tabs.map((tab) => {
        const isOpen = tab.key === value;
        return (
          <button key={tab.key} type="button" role="tab" id={tabId(panelId, tab.key)} aria-selected={isOpen} aria-controls={panelId} tabIndex={isOpen ? 0 : -1} onClick={() => onChange(tab.key)}
            className={`flex h-7 items-center gap-1.5 rounded-md px-2.5 font-medium whitespace-nowrap max-lg:h-10 ${isOpen ? "bg-desk text-ink" : "text-ink-soft hover:bg-paper hover:text-ink"}`}>
            {tab.label}
            {tab.count !== undefined && <span className={`tabular-nums ${isOpen ? "text-ink-soft" : "text-ink-faint"}`}>{tab.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** The part of the page that changes with the tabs. */
export function TabPanel({ id, tab, children }: { id: string; tab: string; children: ReactNode }) {
  return <div id={id} role="tabpanel" aria-labelledby={tabId(id, tab)}>{children}</div>;
}

function tabId(panelId: string, key: string): string {
  return `${panelId}-${key}`;
}
