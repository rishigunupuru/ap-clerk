/** The classes behind each colour with a meaning, so every component draws "held" the same way. */

export type Tone = "accent" | "approved" | "held" | "review" | "blocked" | "rejected" | "problem";

interface ToneClasses {
  /** Words and icons. */
  text: string;
  /** A pale background. */
  wash: string;
  line: string;
  /** Small solid marks: dots, thin bars, icons without words of their own. */
  dot: string;
  mark: string;
  /** Wide bars with words on them. */
  fill: string;
}

export const TONES: Record<Tone, ToneClasses> = {
  accent: { text: "text-accent", wash: "bg-accent-wash", line: "border-accent-line", dot: "bg-accent", mark: "text-accent", fill: "bg-accent-fill text-accent-deep" },
  approved: { text: "text-approved", wash: "bg-approved-wash", line: "border-approved-line", dot: "bg-approved-dot", mark: "text-approved-dot", fill: "bg-approved-fill text-approved" },
  held: { text: "text-held", wash: "bg-held-wash", line: "border-held-line", dot: "bg-held-dot", mark: "text-held-dot", fill: "bg-held-fill text-held" },
  review: { text: "text-review", wash: "bg-review-wash", line: "border-review-line", dot: "bg-review-dot", mark: "text-review-dot", fill: "bg-review-fill text-review" },
  blocked: { text: "text-blocked", wash: "bg-blocked-wash", line: "border-blocked-line", dot: "bg-blocked-dot", mark: "text-blocked-dot", fill: "bg-blocked-fill text-blocked" },
  rejected: { text: "text-rejected", wash: "bg-rejected-wash", line: "border-rejected-line", dot: "bg-rejected-dot", mark: "text-rejected-dot", fill: "bg-rejected-fill text-rejected" },
  problem: { text: "text-problem", wash: "bg-problem-wash", line: "border-problem-line", dot: "bg-problem-dot", mark: "text-problem-dot", fill: "bg-blocked-fill text-problem" },
};
