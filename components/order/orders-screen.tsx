"use client";
/** Every purchase order: how much of it arrived, how much is approved for payment, and which invoices still wait. */
import { useState } from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/empty-state";
import { SearchInput } from "@/components/ui/search-input";
import { TabPanel, Tabs } from "@/components/ui/tabs";
import { useLoad } from "@/lib/client/use-load";
import type { OrderListItem } from "@/lib/views";
import { OrdersTable } from "./orders-table";
import { sum } from "./words";

type Tab = "all" | "waiting" | "to_come" | "closed";

const TABS: { key: Tab; label: string; shows: (order: OrderListItem) => boolean }[] = [
  { key: "all", label: "All", shows: () => true },
  { key: "waiting", label: "Invoices waiting", shows: (order) => order.openInvoices.length > 0 },
  { key: "to_come", label: "Goods to come", shows: (order) => order.kind === "goods" && order.status === "open" && order.received < order.ordered },
  { key: "closed", label: "Closed", shows: (order) => order.status === "closed" },
];

export function OrdersScreen() {
  const { data: orders, problem, reload } = useLoad<OrderListItem[]>("/api/orders");
  const [tab, setTab] = useState<Tab>("all");
  const [search, setSearch] = useState("");

  const found = orders?.filter((order) => matches(order, search)).toSorted(waitingFirst);
  const shown = found?.filter(TABS.find(({ key }) => key === tab)!.shows);

  return (
    <>
      <PageHeader title="Orders and deliveries">An invoice is approved for payment only when what it bills was ordered and has arrived.</PageHeader>
      <Card className="overflow-hidden">
        {problem ? <ErrorState message={problem.message} onRetry={reload} /> : (
          <>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
              <Tabs label="Filter orders" panelId="orders" value={tab} onChange={setTab}
                tabs={TABS.map(({ key, label, shows }) => ({ key, label, count: found?.filter(shows).length }))} />
              <SearchInput label="Search orders" placeholder="Search by order or supplier" value={search} onChange={(event) => setSearch(event.target.value)} className="w-64 max-sm:w-full lg:ml-auto" />
            </div>
            <TabPanel id="orders" tab={tab}><OrdersTable orders={shown ?? null} /></TabPanel>
          </>
        )}
      </Card>
    </>
  );
}

function matches({ number, title, vendorName }: OrderListItem, search: string): boolean {
  const text = `${number} ${title} ${vendorName}`.toLowerCase();
  return search.toLowerCase().split(/\s+/).every((word) => text.includes(word));
}

/** Orders with invoices waiting come first, the largest amount on top. The others follow by number. */
function waitingFirst(a: OrderListItem, b: OrderListItem): number {
  const amount = (order: OrderListItem) => sum(order.openInvoices.map(({ total }) => total ?? 0));
  return amount(b) - amount(a) || a.number.localeCompare(b.number);
}
