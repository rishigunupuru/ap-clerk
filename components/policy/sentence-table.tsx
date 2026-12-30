/** Every sentence of the policy with what the app does about it, so nothing is dropped silently. A refused one has a coloured row, so nobody takes it for a yes. */
import { Icon, type IconName } from "@/components/icons";
import { Row, Table, Td, Th } from "@/components/ui/table";
import type { PolicySentence } from "@/lib/views";

const RESULTS: Record<PolicySentence["status"], { word: string; icon: IconName; colour: string; meaning: string }> = {
  applied: { word: "Applied", icon: "check-circle", colour: "text-approved", meaning: "" },
  always_on: { word: "Always on", icon: "lock", colour: "text-accent", meaning: "A built-in check decides this, and no policy can change it" },
  refused: { word: "Refused", icon: "cross-circle", colour: "text-held", meaning: "It asks to weaken a built-in check, and no policy can do that" },
  not_supported: { word: "Can't do this yet", icon: "dash", colour: "text-ink-faint", meaning: "AP Clerk has no check for this, so a person still has to do it" },
  unclear: { word: "Unclear", icon: "question", colour: "text-review", meaning: "Not a fixed rule. Write it with a number, or leave it to people" },
};

export function SentenceTable({ sentences }: { sentences: PolicySentence[] }) {
  return (
    <Table label="Every sentence of the policy" head={<><Th className="w-[46%]">Sentence</Th><Th>Result</Th><Th>What the app does</Th></>}>
      {sentences.map(({ id, text, status, effect }) => {
        const { word, icon, colour, meaning } = RESULTS[status];
        return (
          <Row key={id} className={status === "refused" ? "bg-held-wash" : ""}>
            <Td wide>{text}</Td>
            <Td wide className={`font-medium md:whitespace-nowrap ${colour}`}><span className="flex gap-1.5"><Icon name={icon} className="mt-0.5" />{word}</span></Td>
            <Td wide className="text-ink-soft">{effect ?? meaning}</Td>
          </Row>
        );
      })}
    </Table>
  );
}
