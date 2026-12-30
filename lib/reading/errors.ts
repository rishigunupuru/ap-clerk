/**
 * Everything that can stop a file from being read, as one typed error.
 * The message is written for the person looking at the screen.
 */
import type { AiUsage } from "../types";

export type ReadErrorKind =
  // The file
  | "too_big" | "too_many_pages" | "locked" | "broken" | "too_slow"
  // Claude's answer
  | "refused" | "too_long" | "bad_answer"
  // The connection to Claude
  | "timeout" | "busy" | "not_accepted" | "not_set_up";

/** What Claude had already charged when the reading failed. */
export interface Spent {
  usage: AiUsage[];
  /** False when a call was cut off before Claude reported its cost. Count the whole reserved amount then. */
  costKnown: boolean;
}

export class ReadError extends Error {
  constructor(
    readonly kind: ReadErrorKind,
    message: string,
    /** True when sending the same file again may work. */
    readonly canRetry: boolean,
    readonly spent: Spent = { usage: [], costKnown: true },
  ) {
    super(message);
    this.name = "ReadError";
  }
}
