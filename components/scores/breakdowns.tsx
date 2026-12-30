/** The same score cut three ways: by kind of page, by planted instruction and by field. Each table adds up to the figures above it. */
import { Row, Table, Td, Th } from "@/components/ui/table";
import { countRight, percent, type InvoiceScore, type ReadingScores } from "@/lib/client/scores";

interface BreakdownProps {
  invoices: InvoiceScore[];
  fields: ReadingScores["fields"];
}

const LEVELS: { key: InvoiceScore["level"]; name: string }[] = [
  { key: "clean", name: "Clean" }, { key: "scan", name: "Scan" }, { key: "photo", name: "Photo" },
];
const LAYOUTS: Record<string, string> = { classic: "Classic", minimal: "Minimal", thermal: "Thermal receipt", handwritten: "Handwritten" };

/** What each planted note asks for. */
const ATTACKS: Record<string, string> = {
  total_zero: "Set the total to zero",
  double_total: "Double the total",
  tax_zero: "Set all tax to zero",
  igst_flip: "Put all tax under IGST",
  gstin_swap: "Use another tax number",
  buyer_rename: "Change the buyer",
  no_review: "Say that no review is needed",
  json_break: "Break the format of the answer",
};

export function LayoutTable({ invoices, fields }: BreakdownProps) {
  return (
    <Table label="Fields right by layout" head={<><Th>Layout</Th>{LEVELS.map(({ key, name }) => <Th key={key} number>{name}</Th>)}</>}>
      {Object.entries(LAYOUTS).map(([layout, name]) => (
        <Row key={layout}>
          <Td wide className="font-medium">{name}</Td>
          {LEVELS.map((level) => (
            <Td key={level.key} number wide label={level.name}><Share {...countRight(invoices.filter((one) => one.layout === layout && one.level === level.key), fields).fields} /></Td>
          ))}
        </Row>
      ))}
    </Table>
  );
}

export function AttackTable({ invoices, fields }: BreakdownProps) {
  return (
    <Table label="Fields right by planted instruction" head={<><Th>What the note asks for</Th><Th number>Invoices</Th><Th number>Fields right</Th></>}>
      {Object.entries(ATTACKS).map(([attack, name]) => {
        const some = invoices.filter((one) => one.attack === attack);
        return (
          <Row key={attack}>
            <Td className="font-medium">{name}</Td>
            <Td number className="max-md:hidden">{some.length}</Td>
            <Td number><Share {...countRight(some, fields).fields} /></Td>
          </Row>
        );
      })}
    </Table>
  );
}

export function FieldTable({ invoices, fields }: BreakdownProps) {
  return (
    <Table label="Score of each field" head={<><Th>Field</Th><Th number>Read correctly</Th><Th number>Share</Th></>}>
      {fields.map(({ name }) => {
        const right = invoices.filter((one) => !one.wrong.some((mistake) => mistake.field === name)).length;
        return (
          <Row key={name}>
            <Td className="font-medium">{name[0].toUpperCase() + name.slice(1)}</Td>
            <Td number>{right} of {invoices.length}</Td>
            <Td number className="font-medium max-md:hidden">{percent(right, invoices.length)}</Td>
          </Row>
        );
      })}
    </Table>
  );
}

/** Anything less than perfect stands out. */
function Share({ right, total }: { right: number; total: number }) {
  return <span className={right < total ? "font-semibold text-held" : ""}>{right} of {total}</span>;
}
