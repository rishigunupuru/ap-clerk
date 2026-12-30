"use client";
/** Shown when a screen itself breaks. The menu stays, so the visitor can go somewhere else. */
import { PageHeader } from "@/components/shell/page-header";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/empty-state";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <>
      <PageHeader title="Something went wrong" />
      <Card><ErrorState title="This page stopped working" message="Your invoices are safe. Try again, or open another page from the menu." onRetry={retry} /></Card>
    </>
  );
}
