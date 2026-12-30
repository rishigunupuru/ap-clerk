"use client";
/** Shown when a screen itself breaks. The header stays, so the visitor can go somewhere else. */
import { Problem } from "@/components/notice";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <div className="pt-16">
      <Problem message="This page stopped working. Your invoices are safe. Try again, or open another page from the menu." onRetry={retry} />
    </div>
  );
}
