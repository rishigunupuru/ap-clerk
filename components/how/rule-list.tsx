/** Every rule, taken from the same list the code uses, in the order the steps run them. */
import { More } from "@/components/panel";
import { Status } from "@/components/status";
import { personFor } from "@/lib/people";
import { HEADLINE_ORDER, ruleInfo } from "@/lib/rules/catalog";
import type { Role, RuleId } from "@/lib/types";

export const RULE_GROUPS: { title: string; rules: RuleId[] }[] = [
  { title: "Can we trust the document and the reading?", rules: ["R1", "R2"] },
  { title: "Supplier, tax and duplicates", rules: ["R3", "R4", "R5", "R6", "R6s"] },
  { title: "Order and delivery", rules: ["R7", "R7s", "R8s", "R8", "R9", "R9q", "R10"] },
  { title: "Payment safety", rules: ["R11", "R12", "R13"] },
];

export function RuleList() {
  return (
    <>
      {RULE_GROUPS.map(({ title, rules }) => (
        <div key={title} className="pt-2">
          <h3 className="mb-2 font-medium">{title}</h3>
          <ul className="divide-y divide-rule border-y border-rule text-sm">
            {rules.map((id) => <Rule key={id} id={id} />)}
          </ul>
        </div>
      ))}
      <More summary="When several rules fail, which one is asked about first?">
        <p className="max-w-[72ch] pb-2 text-sm">
          Every failure is listed, and approval needs all of them settled. The question is about the first one in this order:{" "}
          {HEADLINE_ORDER.map((id) => ruleInfo(id).name.toLowerCase().replace("po number", "PO number").replace("gst", "GST")).join(", ")}.
        </p>
      </More>
    </>
  );
}

const nameOf = (role: Role) => `${personFor(role).name}, ${personFor(role).title}`;

function whoIsAsked(id: RuleId): string {
  const { role, secondRole } = ruleInfo(id);
  // Only a receiver can count goods. For a service there is nothing to count, so the buyer confirms the work.
  if (id === "R9") return `${nameOf(role)} for goods. ${nameOf("buyer")} for services`;
  return secondRole ? `${nameOf(role)}, then ${nameOf(secondRole)}` : nameOf(role);
}

function Rule({ id }: { id: RuleId }) {
  const { name, sentence, ifNot } = ruleInfo(id);
  return (
    <li id={id} className="grid scroll-mt-4 gap-x-8 gap-y-1.5 py-3 target:bg-accent-wash target:outline-8 target:outline-accent-wash md:grid-cols-[11rem_1fr_13rem] xl:grid-cols-[13rem_1fr_15rem]">
      <span className="font-medium">{name} <span className="font-normal text-ink-faint">{id}</span></span>
      <span>{sentence}</span>
      <span className="flex flex-wrap content-start gap-y-1">
        <span className="sr-only">If not:</span>
        <Status kind={ifNot} />
        <span className="basis-full text-ink-soft">
          Asks {whoIsAsked(id)}
        </span>
      </span>
    </li>
  );
}
