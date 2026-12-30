/** Lets a visitor attack the app with a dishonest invoice and see what happens. */
import type { Metadata } from "next";
import { FoolForm } from "@/components/fool/fool-form";
import { PageHeader } from "@/components/shell/page-header";

export const metadata: Metadata = { title: "Try to fool it" };

export default function FoolPage() {
  return (
    <>
      <PageHeader title="Try to fool it">
        You are a dishonest supplier. The goods on PO-2012 really arrived, so an honest invoice is approved. Change it, send it, and see what stops you.
      </PageHeader>
      <FoolForm />
    </>
  );
}
