/** The three checks on Claude's reading, for a digital PDF and for a scan. */
import { Row, Table, Td, Th } from "@/components/ui/table";

const CHECKS = [
  { check: "The copied words are in the PDF's own text", digital: "Main check", scan: "Not possible, a scan has no text" },
  { check: "Two different Claude models agree on the fields that move money", digital: "Not needed", scan: "Main check" },
  { check: "Lines, tax and total add up to within ₹1", digital: "Yes", scan: "Yes" },
  { check: "Claude's own confidence", digital: "Never used", scan: "Never used" },
];

export function TrustTable() {
  return (
    <Table label="How a reading is checked" head={<><Th className="w-1/2">Check</Th><Th>Digital PDF</Th><Th>Scan or photo</Th></>}>
      {CHECKS.map(({ check, digital, scan }) => (
        <Row key={check}>
          <Td wide className="font-medium">{check}</Td>
          <Td wide label="Digital PDF" className="text-ink-soft">{digital}</Td>
          <Td wide label="Scan or photo" className="text-ink-soft">{scan}</Td>
        </Row>
      ))}
    </Table>
  );
}
