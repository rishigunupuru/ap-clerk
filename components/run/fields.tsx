/** What Claude read, the words each value came from, and how code confirmed it. In a digital PDF the words can be marked on the page. */
import { Icon } from "@/components/icons";
import { Row, Table, Td, Th } from "@/components/ui/table";
import { formatCost, formatSeconds } from "@/lib/client/format";
import type { RunDetail } from "@/lib/views";
import type { FieldRow } from "./field-rows";
import type { Mark } from "./invoice-file";

interface FieldsProps {
  run: RunDetail;
  rows: FieldRow[];
  mark: Mark | null;
  onMark: (mark: Mark) => void;
}

export function Fields({ run, rows, mark, onMark }: FieldsProps) {
  // A scan is only a picture, so there is no text whose place on the page is known.
  const canMark = run.quality?.isScan === false;
  return (
    <>
      <Table label="Invoice fields" className="max-md:border-t max-md:border-rule" head={<><Th>Field</Th><Th>Value</Th><Th>Words on the invoice</Th><Th number>Page</Th><Th>{canMark ? "In the PDF's text" : "Two readings"}</Th></>}>
        {rows.map(({ key, label, value, words, page, proof }) => (
          <Row key={key} selected={canMark && words !== null && mark?.words === words}>
            <Td className="whitespace-nowrap text-ink-soft">
              {canMark && words
                ? <button type="button" aria-pressed={mark?.words === words} title="Show these words on the invoice" onClick={() => onMark({ page: page ?? 1, words, isPicked: true })} className={ROW_BUTTON}>{label}</button>
                : label}
            </Td>
            <Td wide className={`wrap-anywhere max-md:order-1 md:min-w-38 ${value ? "font-medium" : "text-ink-faint"}`}>{value ? <bdi>{value}</bdi> : "Not printed"}</Td>
            <Td wide className="wrap-anywhere text-ink-soft max-md:order-1">{words && <q><bdi>{words}</bdi></q>}</Td>
            <Td number className="text-ink-faint max-md:hidden">{page}</Td>
            <Td><Proof proof={proof} /></Td>
          </Row>
        ))}
      </Table>
      <p className="border-t border-rule px-4 py-3 text-xs text-ink-faint">
        {canMark && "Choose a row to see its words on the invoice. "}{run.ai && howItWasRead(run.ai)}
      </p>
    </>
  );
}

/** The whole row reacts to a click, like the rows that lead to another page. */
const ROW_BUTTON = "row-link text-left after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent";

function Proof({ proof: { kind, text } }: Pick<FieldRow, "proof">) {
  if (kind === "none") return <span className="whitespace-nowrap text-ink-faint">{text}</span>;
  const isDoubt = kind === "doubt";
  return (
    <span className={`flex gap-1.5 font-medium ${isDoubt ? "text-held" : "text-approved"}`}>
      <Icon name={isDoubt ? "alert" : "check-circle"} className={`mt-0.5 ${isDoubt ? "text-held-dot" : "text-approved-dot"}`} />{text}
    </span>
  );
}

function howItWasRead({ readings, model, ms, costMicroUsd, source }: NonNullable<RunDetail["ai"]>): string {
  const times = `Read ${readings === 2 ? "twice" : "once"} by Claude (${model}) in ${formatSeconds(ms)}, for ${formatCost(costMicroUsd)}.`;
  return source === "saved" ? `${times} This is a saved reading of the same file. Nothing was read live this time.` : times;
}
