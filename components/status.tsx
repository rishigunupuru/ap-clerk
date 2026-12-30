/** Every status in the app: an icon, a word and a colour, always together. */
import { Icon, type IconName } from "./icons";
import type { Outcome, RunState } from "@/lib/types";

export type StatusKind = Outcome | "working" | "could_not_finish";

export const STATUS: Record<StatusKind, { word: string; icon: IconName; text: string; wash: string }> = {
  approved: { word: "Approved for payment", icon: "check-circle", text: "text-approved", wash: "bg-approved-wash" },
  held: { word: "Held", icon: "pause", text: "text-held", wash: "bg-held-wash" },
  needs_review: { word: "Needs review", icon: "question", text: "text-review", wash: "bg-review-wash" },
  blocked: { word: "Blocked", icon: "stop", text: "text-blocked", wash: "bg-blocked-wash" },
  rejected: { word: "Rejected", icon: "cross-circle", text: "text-rejected", wash: "bg-rejected-wash" },
  working: { word: "Working", icon: "working", text: "text-ink-soft", wash: "bg-desk" },
  could_not_finish: { word: "Could not finish", icon: "warning", text: "text-problem", wash: "bg-problem-wash" },
};

/** Until a run has an outcome, its status is the state of the system. */
export function statusOf(state: RunState, outcome: Outcome | null): StatusKind {
  if (state === "could_not_finish") return "could_not_finish";
  return state === "finished" && outcome ? outcome : "working";
}

export function Status({ kind, large = false }: { kind: StatusKind; large?: boolean }) {
  const { word, icon, text, wash } = STATUS[kind];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded whitespace-nowrap font-medium ${text} ${wash} ${large ? "px-2.5 py-1 text-base" : "px-2 py-0.5 text-xs"}`}
    >
      <Icon name={icon} size={large ? 18 : 14} />
      {word}
    </span>
  );
}
