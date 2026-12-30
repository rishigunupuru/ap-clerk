/** A status in a small coloured box: a dot, a word and a colour, always together. */
import { Icon } from "@/components/icons";
import type { Outcome, RunState } from "@/lib/types";
import { TONES, type Tone } from "./tones";

export type StatusKind = Outcome | "running" | "could_not_finish";

export const STATUS: Record<StatusKind, { word: string; tone: Tone }> = {
  approved: { word: "Approved", tone: "approved" },
  held: { word: "Held", tone: "held" },
  needs_review: { word: "Needs review", tone: "review" },
  blocked: { word: "Blocked", tone: "blocked" },
  rejected: { word: "Rejected", tone: "rejected" },
  running: { word: "Running", tone: "accent" },
  could_not_finish: { word: "Could not finish", tone: "problem" },
};

/** Until an invoice has an outcome, its status is the state of the system. */
export function statusOf(state: RunState, outcome: Outcome | null): StatusKind {
  if (state === "could_not_finish") return "could_not_finish";
  return state === "finished" && outcome ? outcome : "running";
}

/** Pass a label where the sentence needs other words, such as "Approved for payment" or "Still held". */
export function StatusPill({ kind, label }: { kind: StatusKind; label?: string }) {
  const { word, tone } = STATUS[kind];
  const { text, wash, dot } = TONES[tone];
  return (
    <span className={`inline-flex h-[1.375rem] items-center gap-1.5 rounded px-2 text-xs font-medium whitespace-nowrap ${text} ${wash}`}>
      {/* A failure of the system gets a triangle, so it never looks like a blocked invoice. */}
      {kind === "could_not_finish" ? <Icon name="warning" size={12} /> : <span aria-hidden="true" className={`size-1.5 rounded-full ${dot}`} />}
      {label ?? word}
    </span>
  );
}
