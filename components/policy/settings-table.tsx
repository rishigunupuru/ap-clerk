/** The five settings a policy may change: the value now, the value in a draft, and how far a policy can go. */
import { Row, Table, Td, Th } from "@/components/ui/table";
import { SETTINGS } from "@/lib/client/policy-words";
import { DEFAULT_SETTINGS } from "@/lib/demo/data";
import { formatRupees } from "@/lib/money";
import type { PolicySettings } from "@/lib/types";
import type { PolicyPage, PolicyVersionView } from "@/lib/views";

/** lib/reading/policy.ts enforces these. The built-in value is the loosest one allowed. */
const ALLOWED: Record<keyof PolicySettings, string> = {
  smallPriceRisePct: `0% to ${DEFAULT_SETTINGS.smallPriceRisePct}%`,
  smallPriceRisePerPo: `₹0 to ${formatRupees(DEFAULT_SETTINGS.smallPriceRisePerPo)}`,
  missingPo: "Ask a person, or reject it",
  financeSignoffAbove: "Any amount",
  maxInvoiceAgeDays: "Any number of days",
};
const SOURCE = { policy: "Your policy", default: "Built in" };

interface SettingsTableProps {
  live: PolicyVersionView;
  draft: PolicyVersionView | null;
  /** Limits that apply today and that the draft would loosen. */
  loosens: PolicyPage["loosens"];
}

export function SettingsTable({ live, draft, loosens }: SettingsTableProps) {
  return (
    <Table label={draft ? "Settings now and in the draft" : "Settings that apply now"}
      head={<><Th className="w-2/5">Setting</Th><Th>Now</Th><Th>{draft ? `In version ${draft.version}` : "Comes from"}</Th><Th>A policy may set</Th></>}>
      {SETTINGS.map(({ key, name, value }) => {
        const isChanged = draft !== null && value(draft.settings) !== value(live.settings);
        return (
          <Row key={key}>
            <Td wide className="font-medium">{name}</Td>
            <Td wide={isChanged} label="Now" className={isChanged ? "text-ink-faint" : "font-medium"}>{value(live.settings)}</Td>
            <Td wide={isChanged} label={draft ? "Draft" : undefined}>
              {draft === null && <span className="text-ink-soft">{SOURCE[live.from[key]]}</span>}
              {draft && (isChanged ? <span className="font-medium text-accent">{value(draft.settings)}</span> : <span className="text-ink-faint">No change</span>)}
              {loosens.includes(key) && <span className="text-xs font-medium text-held max-md:ml-2 md:block">Looser than now</span>}
            </Td>
            <Td wide label="A policy may set" className="text-ink-soft">{ALLOWED[key]}</Td>
          </Row>
        );
      })}
    </Table>
  );
}
