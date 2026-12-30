/** Every check as a row: what the invoice says, what our record says, and whether they match. Problems come first. */
import { Icon, type IconName } from "@/components/icons";
import { STATUS } from "@/components/ui/status-pill";
import { Row, Table, Td, Th } from "@/components/ui/table";
import { TONES, type Tone } from "@/components/ui/tones";
import { Words } from "@/components/words";
import type { CheckView, RunDetail } from "@/lib/views";

/** `tone` is null for grey: nobody has to look at it. `place` sorts the rows. */
interface Look { place: number; icon: IconName; tone: Tone | null }

export function Checks({ run, before }: { run: RunDetail; before: CheckView[] | null }) {
  const rows = run.checks.map((check) => ({ check, look: lookOf(check, run) })).sort((a, b) => a.look.place - b.look.place);
  return (
    <Table label="Checks" className="max-md:border-t max-md:border-rule" head={<><Th>Check</Th><Th className="w-[33%]">Invoice says</Th><Th className="w-[29%]">Our record says</Th><Th>Result</Th></>}>
      {rows.map(({ check, look }) => {
        const was = before?.find((one) => one.name === check.name)?.result;
        const hasChanged = was !== undefined && was !== check.result;
        return (
          // The key changes with the result, so a changed row is drawn again and lights up for a moment.
          <Row key={`${check.name}, ${check.result}`} className={`transition-colors duration-1500 ${hasChanged ? "starting:bg-accent-wash" : ""}`}>
            <Td className="font-medium whitespace-nowrap">{check.name}</Td>
            <Td wide label="Invoice says" className="wrap-anywhere text-ink-soft max-md:order-1">
              <bdi><Words>{check.invoiceSays}</Words></bdi>
              {check.invoiceNote && <span className="block text-xs text-ink-faint">{check.invoiceNote}</span>}
              {check.status === "note" && <span className="block text-xs text-ink-faint">{check.sentence}</span>}
            </Td>
            <Td wide label="Our record says" className="wrap-anywhere text-ink-soft max-md:order-1"><Words>{check.recordSays}</Words></Td>
            <Td className="whitespace-nowrap">
              <span className={`flex gap-1.5 font-medium ${look.tone ? TONES[look.tone].text : "text-ink-faint"}`}>
                <Icon name={look.icon} className={`mt-0.5 ${look.tone ? TONES[look.tone].mark : ""}`} />
                <span>{check.result}{hasChanged && <span className="block text-xs font-normal text-ink-faint">Was: {was}</span>}</span>
              </span>
            </Td>
          </Row>
        );
      })}
    </Table>
  );
}

function lookOf({ status, rules, result }: CheckView, { outcome, decision }: RunDetail): Look {
  if (status === "fail") {
    // The main problem comes first, also when the invoice was rejected for it.
    const isMain = decision !== null && rules.includes(decision.failed[0]);
    const isAsked = isMain && decision.question !== null && outcome !== "blocked";
    return { place: isMain ? 0 : 1, icon: isAsked ? "question" : isMain ? "cross-circle" : "alert", tone: isMain && outcome ? STATUS[outcome].tone : "held" };
  }
  if (status === "not_run") return result === "Waiting" ? { place: 2, icon: "clock", tone: null } : { place: 5, icon: "dash", tone: null };
  if (status === "note") return { place: 3, icon: "note", tone: null };
  return { place: 4, icon: "check-circle", tone: "approved" };
}
