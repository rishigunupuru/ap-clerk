"use client";
/** Finds invoices by supplier or number. It opens the invoice list at /invoices?search=… */
import Form from "next/form";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { SearchInput } from "@/components/ui/search-input";

interface InvoiceSearchProps {
  /** Lets the visitor press "/" to jump here. Only one search on a page should have this. */
  shortcut?: boolean;
  onSearch?: () => void;
  className?: string;
}

export function InvoiceSearch({ shortcut = false, onSearch, className = "" }: InvoiceSearchProps) {
  const current = useSearchParams().get("search") ?? "";
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!shortcut) return;
    function focusOnSlash(event: KeyboardEvent) {
      const isTyping = event.target instanceof HTMLElement && event.target.matches("input, textarea, select, [contenteditable]");
      if (event.key !== "/" || event.ctrlKey || event.metaKey || isTyping) return;
      event.preventDefault();
      input.current?.focus();
    }
    document.addEventListener("keydown", focusOnSlash);
    return () => document.removeEventListener("keydown", focusOnSlash);
  }, [shortcut]);

  return (
    <Form action="/invoices" onSubmit={onSearch} role="search" className={className}>
      {/* The key puts the current search back in the box after a reload or the back button. */}
      <SearchInput key={current} ref={input} label="Search invoices by supplier or number" placeholder="Search by supplier or number"
        name="search" defaultValue={current} hint={shortcut ? "/" : undefined} />
    </Form>
  );
}
