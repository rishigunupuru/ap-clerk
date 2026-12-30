"use client";
/** The Invoices page: every invoice of this demo, with tabs, search and sorting. */
import { Suspense, useState } from "react";
import { InvoiceSearch } from "@/components/shell/invoice-search";
import { PageHeader } from "@/components/shell/page-header";
import { useShell } from "@/components/shell/shell-state";
import { Banner } from "@/components/ui/banner";
import { InvoiceList } from "./invoice-list";
import { ResetDemo } from "./reset-demo";
import { UploadInvoice } from "./upload-invoice";

export function InvoicesScreen() {
  const { refreshWaiting } = useShell();
  const [resets, setResets] = useState(0);

  function showReset() {
    setResets(resets + 1);
    refreshWaiting();
  }

  return (
    <>
      <PageHeader title="Invoices" actions={<><ResetDemo onDone={showReset} /><UploadInvoice tone="primary" /></>}>
        Every invoice in this demo and what happened to it.
      </PageHeader>
      {resets > 0 && <Banner kind="success" title="The demo is back at its starting point" className="mb-4">The example invoices, orders and deliveries are as they were when you arrived.</Banner>}
      <Suspense>
        {/* Wider screens have the search in the bar at the top. */}
        <InvoiceSearch className="mb-4 sm:hidden" />
        <InvoiceList key={resets} />
      </Suspense>
    </>
  );
}
