"use client";
/** The list on the Invoices page. The tab, the search and the sorting are kept in the address, so "back" returns to the same list. */
import { useSearchParams } from "next/navigation";
import { Icon } from "@/components/icons";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/empty-state";
import { TabPanel } from "@/components/ui/tabs";
import { count, midSentence } from "@/lib/client/format";
import { useLoad } from "@/lib/client/use-load";
import type { InvoiceListView, InvoiceTab } from "@/lib/views";
import { InvoiceTable } from "./invoice-table";
import { InvoiceTabs, TABS } from "./invoice-tabs";
import { SORTS, sortRuns, type Sort } from "./sort";
import { useReloadWhileRunning } from "./use-reload-while-running";

export function InvoiceList() {
  const params = useSearchParams();
  const search = params.get("search")?.trim() ?? "";
  // The key starts a new search from an empty list, so old rows are never shown as its result.
  return <Results key={search} search={search} tab={oneOf(TABS, params.get("tab"), "all")} sort={oneOf(SORTS, params.get("sort"), "needs_person")} />;
}

function Results({ search, tab, sort }: { search: string; tab: InvoiceTab; sort: Sort }) {
  const address = `/api/invoices?search=${encodeURIComponent(search)}`;
  // Sample history is a list of its own, loaded when its tab is opened. The other tabs filter the same rows.
  const demo = useLoad<InvoiceListView>(address);
  const history = useLoad<InvoiceListView>(tab === "history" ? `${address}&tab=history` : null);
  const { data, problem, reload } = tab === "history" ? history : demo;
  useReloadWhileRunning(demo.data?.invoices, demo.reload);

  const { shows, emptyTitle, emptyText } = TABS[tab];
  const runs = data && sortRuns(data.invoices.filter(shows), sort);
  const changeSort = (next: Sort) => setInAddress("sort", next);
  // On the other tabs nobody or everybody is waited for, so the usual order needs no words.
  const order = tab === "all" || sort !== "needs_person" ? SORTS[sort] : null;

  return (
    <Card aria-label="Invoices" className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-3">
        <InvoiceTabs tabs={["all", "needs_person", "approved", "blocked", "rejected", "history"]} counts={demo.data?.counts ?? null}
          value={tab} onChange={(next) => setInAddress("tab", next)} panelId="invoice-list" />
        {/* A wide screen sorts with the headings, so it only needs to be told the order. */}
        {order && <p className="text-xs text-ink-faint max-xl:hidden">{order}</p>}
        <span className="relative max-sm:w-full xl:hidden">
          <select aria-label="Sort the invoices" value={sort} onChange={(event) => changeSort(event.target.value as Sort)}
            className="h-8 w-full appearance-none rounded-md border border-rule-strong bg-sheet pr-8 pl-2.5 max-lg:h-10 max-lg:text-lg">
            {Object.entries(SORTS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
          <Icon name="chevron-down" size={14} className="pointer-events-none absolute inset-y-0 right-2.5 my-auto text-ink-faint" />
        </span>
      </div>
      {search && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-rule px-4 py-2.5">
          <p>{runs ? count(runs.length, "result") : "Searching"} for <b className="font-medium break-all">{search}</b></p>
          <ButtonLink tone="quiet" href="/invoices" className="min-h-6">Clear search</ButtonLink>
        </div>
      )}
      <p role="status" className="sr-only">{runs ? `${count(runs.length, "invoice")} shown${order ? `, ${midSentence(order)}` : ""}` : "Loading the invoices"}</p>
      <TabPanel id="invoice-list" tab={tab}>
        {problem && !data ? <ErrorState title="The invoices couldn't be loaded" message={problem.message} onRetry={reload} />
          : runs?.length !== 0 ? <InvoiceTable runs={runs} sorting={{ sort, onSort: changeSort }} />
          : search ? <EmptyState icon="search" title="No invoices match" action={tab !== "all" && <Button onClick={() => setInAddress("tab", "all")}>Search all invoices</Button>}>Check the spelling, or search for part of the supplier, the invoice number or the order.</EmptyState>
          : <EmptyState title={emptyTitle}>{emptyText}</EmptyState>}
      </TabPanel>
    </Card>
  );
}

/** Changes one part of the address without loading the page again. */
function setInAddress(name: string, value: string): void {
  const params = new URLSearchParams(window.location.search);
  params.set(name, value);
  window.history.replaceState(null, "", `?${params}`);
}

/** Someone can type anything into the address, so an unknown value counts as the usual one. */
function oneOf<Key extends string>(known: Record<Key, unknown>, value: string | null, usual: Key): Key {
  return value !== null && Object.hasOwn(known, value) ? (value as Key) : usual;
}
