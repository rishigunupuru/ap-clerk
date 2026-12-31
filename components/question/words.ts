/** Words for the question card. The rules write the full sentences; the ones asked most often get a shorter headline. */
import { midSentence } from "@/lib/client/format";
import { formatRupees } from "@/lib/money";
import { personFor } from "@/lib/people";
import { ruleInfo } from "@/lib/rules/catalog";
import type { Choice, Person, Question } from "@/lib/types";
import type { RunDetail } from "@/lib/views";

/** "Farhan, finance lead" */
export function who({ name, title }: Pick<Person, "name" | "title">): string {
  return `${name}, ${midSentence(title)}`;
}

/** Who answers now. The second person, once the first one has answered. */
export function answeringPerson({ acting }: RunDetail, { role }: Question): Pick<Person, "name" | "title"> {
  return acting ?? personFor(role);
}

/** The headline between two people who must agree. */
export function waitsForSecond(run: RunDetail, question: Question): string {
  return `${run.firstApproval?.person.name} has answered. ${answeringPerson(run, question).name} must agree too.`;
}

/** Said before the first person answers, so they know that their yes isn't the last word. */
export function whoElse({ rule, role }: Question): string {
  const { role: first, secondRole } = ruleInfo(rule);
  return secondRole && role === first ? `Rejecting takes one person. Any other answer also needs ${who(personFor(secondRole))}. ` : "";
}

/** A sentence used as a headline has no full stop. Two sentences keep theirs. */
export function asHeadline(sentence: string): string {
  return /\. /.test(sentence) ? sentence : sentence.replace(/\.$/, "");
}

export function questionTitle({ decision, sentence, suggestedOrders, firstApproval }: RunDetail): string {
  const rule = decision?.question?.rule;
  const { atRisk, found } = decision?.checks.find((check) => check.rule === rule) ?? {};
  if (suggestedOrders.length === 1) return `No order number (PO) is printed. Is this ${suggestedOrders[0].number}?`;
  if (suggestedOrders.length > 1) return "No order number (PO) is printed. Which order is this for?";
  if (rule === "R11") return found?.startsWith("Account") ? "This is not the bank account in our records" : "The bank details don't match our record";
  if (rule === "R10" && atRisk) return `This is ${formatRupees(atRisk)} more than the order has left`;
  // For the second person, the sentence goes on with what the first one said. The question under the headline says that too.
  return asHeadline(firstApproval ? sentence.split(` ${firstApproval.person.name} `)[0] : sentence);
}

/** Many questions start with the reason. The headline or the comparison under it already gives that. */
export function questionText({ decision, sentence }: RunDetail): string {
  return decision?.question?.text.replace(sentence, "").trim() ?? "";
}

/** "Misprint: pay the account in our records" becomes a card called "Misprint" with a line under it. */
export function cardFor({ label }: Pick<Choice, "label">): { value: string; label: string; note?: string } {
  const [short, note] = label.split(": ");
  return { value: label, label: short, note: note && note[0].toUpperCase() + note.slice(1) };
}
