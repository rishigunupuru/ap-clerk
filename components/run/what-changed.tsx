/** What the last answer or delivery changed: on this invoice, and on others from the same supplier. */
import { Icon } from "@/components/icons";
import { Banner } from "@/components/ui/banner";
import { Card, CardHeader } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { StatusPill } from "@/components/ui/status-pill";
import { Row, RowLink, Table, Td, Th } from "@/components/ui/table";
import { Words } from "@/components/words";
import { count, formatTime, midSentence } from "@/lib/client/format";
import type { Outcome, RuleId } from "@/lib/types";
import type { ChangedRun, RunDetail } from "@/lib/views";

export function WhatChanged({ run, moved }: { run: RunDetail; moved: ChangedRun[] }) {
  if (run.attempts.length < 2) return null;
  const [before, after] = run.attempts.slice(-2);
  const solved = checksNamed(run, before.failed.filter((rule) => !after.failed.includes(rule)));
  const added = checksNamed(run, after.failed.filter((rule) => !before.failed.includes(rule)));

  return (
    <>
      <Banner kind={after.outcome === "approved" ? "success" : "info"} icon="history" title={after.trigger} end={formatTime(after.at)} className="mb-4 wrap-anywhere">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <BeforeAfter before={before.outcome} after={after.outcome} />
          <span>
            {solved && `Solved: ${solved}. `}
            {added && `New problem: ${added}. `}
            {after.outcome === "rejected" ? "The invoice is closed." : "Only the rules ran again, on the saved reading."}
          </span>
        </span>
      </Banner>
      {moved.length > 0 && <MovedInvoices moved={moved} />}
    </>
  );
}

/** "delivery, bank account", with the names from the table of checks. */
function checksNamed(run: RunDetail, rules: RuleId[]): string {
  return run.checks.filter((check) => check.rules.some((rule) => rules.includes(rule))).map(({ name }) => midSentence(name)).join(", ");
}

function BeforeAfter({ before, after }: { before: Outcome | null; after: Outcome }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {before && before !== after && <><StatusPill kind={before} /><Icon name="arrow-right" size={14} className="text-ink-ghost" /><span className="sr-only">is now</span></>}
      <StatusPill kind={after} label={before === after ? `Still ${after.replace("_", " ")}` : undefined} />
    </span>
  );
}

function MovedInvoices({ moved }: { moved: ChangedRun[] }) {
  return (
    <Card className="mb-4">
      <CardHeader title={`${count(moved.length, "other invoice")} moved too`} end="Checked again because of this answer" />
      <Table label="Other invoices that moved" className="max-md:border-t max-md:border-rule" head={<><Th>Invoice</Th><Th number>Amount</Th><Th>Status</Th><Th>Why</Th></>}>
        {moved.map((one) => (
          <Row key={one.runId}>
            <Td className="whitespace-nowrap"><RowLink href={`/runs/${one.runId}`}>{one.invoiceNumber ?? "No number"}</RowLink></Td>
            <Td number><Money paise={one.total} /></Td>
            <Td wide><BeforeAfter before={one.before} after={one.after} /></Td>
            <Td wide className="text-ink-soft"><Words>{one.sentence}</Words></Td>
          </Row>
        ))}
      </Table>
    </Card>
  );
}
