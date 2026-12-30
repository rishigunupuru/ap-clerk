/** The tabs above a list of invoices. The overview and the Invoices page use the same ones. */
import { Tabs } from "@/components/ui/tabs";
import type { InvoiceTab, RunListItem } from "@/lib/views";

interface TabInfo {
  label: string;
  shows: (run: RunListItem) => boolean;
  /** What the list says when nothing is on this tab. */
  emptyTitle: string;
  emptyText: string;
}

export const TABS: Record<InvoiceTab, TabInfo> = {
  all: { label: "All", shows: () => true, emptyTitle: "No invoices yet", emptyText: "Run an example or upload an invoice, and it will show up here." },
  needs_person: { label: "Needs a person", shows: (run) => run.waitingFor !== null, emptyTitle: "Nothing is waiting", emptyText: "Every invoice has been decided." },
  approved: { label: "Approved", shows: (run) => run.outcome === "approved", emptyTitle: "Nothing is approved yet", emptyText: "An invoice is approved for payment when every check passes." },
  blocked: { label: "Blocked", shows: (run) => run.outcome === "blocked", emptyTitle: "Nothing is blocked", emptyText: "A bill we already approved ends up here if it is sent again." },
  rejected: { label: "Rejected", shows: (run) => run.outcome === "rejected", emptyTitle: "Nothing is rejected", emptyText: "An invoice that a person turns down ends up here." },
  history: { label: "Sample history", shows: () => true, emptyTitle: "No sample history", emptyText: "Invoices approved before this demo began are listed here." },
};

interface InvoiceTabsProps {
  tabs: InvoiceTab[];
  /** Null while the invoices load. */
  counts: Partial<Record<InvoiceTab, number>> | null;
  value: InvoiceTab;
  onChange: (tab: InvoiceTab) => void;
  panelId: string;
}

export function InvoiceTabs({ tabs, counts, value, onChange, panelId }: InvoiceTabsProps) {
  // Most visitors never reject an invoice, so that tab only appears once there is one.
  const shown = tabs.filter((tab) => tab !== "rejected" || tab === value || (counts?.rejected ?? 0) > 0);
  return (
    <Tabs label="Filter invoices" panelId={panelId} value={value} onChange={onChange}
      tabs={shown.map((tab) => ({ key: tab, label: TABS[tab].label, count: counts?.[tab] }))} />
  );
}
