/** Which past invoices would have ended differently under the draft. Their real outcomes don't change. */
import { Card, CardHeader } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { StatusPill } from "@/components/ui/status-pill";
import { Row, RowLink, Table, Td, Th } from "@/components/ui/table";
import { count, shortName } from "@/lib/client/format";
import { focusOnMount } from "@/lib/client/focus";
import type { PolicyTest } from "@/lib/views";

export function PolicyTestResult({ test: { tested, history, changes, untested }, version }: { test: PolicyTest; version: number }) {
  return (
    <div ref={focusOnMount} tabIndex={-1} className="outline-none">
      <Card>
        <CardHeader title={`${changes.length} of ${count(tested, "past invoice")} would end differently`}
          note={`${history} of the ${tested} are sample history. The test used no AI, and the real outcomes stay as they are.`} />
        {changes.length > 0 && (
          <Table label={`Past invoices that version ${version} would change`}
            head={<><Th>Supplier and invoice</Th><Th number>Amount</Th><Th className="md:pl-6">Now</Th><Th>In version {version}</Th><Th>Why</Th></>}>
            {changes.map((one) => <ChangedInvoice key={one.runId} one={one} version={version} />)}
          </Table>
        )}
        {untested.length > 0 && (
          <p className="border-t border-rule px-4 py-3 text-xs text-ink-faint">
            No past invoice reached these rules, so the test says nothing about them: {untested.join(", ")}.
          </p>
        )}
      </Card>
    </div>
  );
}

function ChangedInvoice({ one, version }: { one: PolicyTest["changes"][number]; version: number }) {
  const supplier = one.vendorName ? shortName(one.vendorName) : "Supplier not known";
  return (
    <Row>
      <Td className="md:whitespace-nowrap">
        {/* Sample history was never run here, so it has no page to open. */}
        {one.isHistory ? <span className="font-medium">{supplier}</span> : <RowLink href={`/runs/${one.runId}`}>{supplier}</RowLink>}
        <span className="block text-xs text-ink-faint">{one.invoiceNumber ?? "No number"}{one.isHistory && ", sample history"}</span>
      </Td>
      <Td number className="font-medium"><Money paise={one.total} /></Td>
      <Td label="Now" className="md:pl-6"><StatusPill kind={one.before} /></Td>
      <Td label={`Version ${version}`}><StatusPill kind={one.after} /></Td>
      <Td wide className="text-ink-soft">{one.sentence}</Td>
    </Row>
  );
}
