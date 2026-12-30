/** The five settings a policy may change, in the words shown on screen. */
import { formatRupees } from "../money";
import type { PolicySettings } from "../types";

interface SettingWords {
  key: keyof PolicySettings;
  name: string;
  value: (settings: PolicySettings) => string;
}

export const SETTINGS: SettingWords[] = [
  { key: "smallPriceRisePct", name: "Price rise that needs only one person", value: (s) => (s.smallPriceRisePct === 0 ? "None" : `Up to ${s.smallPriceRisePct}%`) },
  { key: "smallPriceRisePerPo", name: "Total of those price rises on one order", value: (s) => (s.smallPriceRisePerPo === 0 ? "None" : `Up to ${formatRupees(s.smallPriceRisePerPo)}`) },
  { key: "missingPo", name: "Invoice with no PO number", value: (s) => (s.missingPo === "ask" ? "Ask a person" : "Reject it") },
  { key: "financeSignoffAbove", name: "Finance lead also signs", value: (s) => (s.financeSignoffAbove === null ? "Not needed" : `Above ${formatRupees(s.financeSignoffAbove)}`) },
  { key: "maxInvoiceAgeDays", name: "Oldest invoice accepted", value: (s) => (s.maxInvoiceAgeDays === null ? "No limit" : `${s.maxInvoiceAgeDays} days`) },
];
