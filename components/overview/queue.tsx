"use client";
/** The invoices of this demo, those that wait for a person first. The Invoices page has the full list. */
import { useState } from "react";
import { InvoiceTable } from "@/components/invoices/invoice-table";
import { InvoiceTabs, TABS } from "@/components/invoices/invoice-tabs";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { TabPanel } from "@/components/ui/tabs";
import type { InvoiceTab, RunListItem } from "@/lib/views";

const QUEUE_TABS: InvoiceTab[] = ["all", "needs_person", "approved", "blocked", "rejected"];
const MOST_ROWS = 10;

export function Queue({ runs, className = "" }: { runs: RunListItem[] | null; className?: string }) {
  const [tab, setTab] = useState<InvoiceTab>("all");
  const counts = runs && Object.fromEntries(QUEUE_TABS.map((key) => [key, runs.filter(TABS[key].shows).length]));
  const matching = runs?.filter(TABS[tab].shows) ?? null;

  return (
    <Card aria-label="Invoices" className={`overflow-hidden ${className}`}>
      <div className="flex items-center justify-between gap-4 px-4 py-3">
        <InvoiceTabs tabs={QUEUE_TABS} counts={counts} value={tab} onChange={setTab} panelId="queue" />
        {tab === "all" && <p className="text-xs whitespace-nowrap text-ink-faint max-md:hidden">Needs a person first</p>}
      </div>
      <TabPanel id="queue" tab={tab}>
        {matching?.length === 0
          ? <EmptyState title={TABS[tab].emptyTitle}>{TABS[tab].emptyText}</EmptyState>
          : <InvoiceTable runs={matching && matching.slice(0, MOST_ROWS)} />}
        {matching && matching.length > MOST_ROWS && (
          <div className="border-t border-rule px-4 py-3"><ButtonLink tone="quiet" href={`/invoices?tab=${tab}`}>Show all {matching.length} invoices</ButtonLink></div>
        )}
      </TabPanel>
    </Card>
  );
}
