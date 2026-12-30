/** Words about the seven steps, shared by the small step bar and the large step tracker. */
import type { StageKey } from "@/lib/types";
import type { StepView } from "@/lib/views";

/** "Step 5, order and delivery". Steps are counted from 1, as people count them. */
export function stepLabel(steps: Pick<StepView, "name">[], number: number): string {
  const { name } = steps[number - 1];
  return `Step ${number}, ${name[0].toLowerCase()}${name.slice(1)}`;
}

/** Names that fit one seventh of the page. The other steps use their full name. */
export const SHORT_NAMES: Partial<Record<StageKey, string>> = {
  vendor: "Supplier checks",
  payment: "Bank and limits",
};
