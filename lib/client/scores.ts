/**
 * The shape of data/scores.json, the file a measuring script writes and the Scores page shows.
 * The two parts are kept apart on purpose: one is about Claude's reading, the other about our rules.
 */
import type { Outcome } from "../types";

export interface Scores {
  /** "2026-12-30" */
  measuredOn: string;
  model: string;
  /** Null until it has been measured. */
  reading: ReadingScores | null;
  decisions: DecisionScores | null;
}

/** How often Claude reads each field correctly, on invoices we did not make. */
export interface ReadingScores {
  /** Where the invoices came from, in one plain sentence, and a link to them. */
  source: string;
  sourceUrl: string;
  invoices: number;
  fields: { name: string; correct: number; total: number }[];
  /** Every value read wrongly, so nobody has to take the percentage on trust. */
  mistakes: {
    invoice: string;
    field: string;
    expected: string;
    read: string | null;
    /** Did our own checks stop this invoice? If not, the mistake got through. */
    stopped: boolean;
  }[];
  /** Invoices read correctly that our checks stopped anyway. */
  stoppedThoughRight: number;
  medianSeconds: number;
  costPerInvoiceMicroUsd: number;
}

/** Whether our own test invoices end with the outcome they should. */
export interface DecisionScores {
  cases: {
    id: string;
    title: string;
    expected: Outcome;
    /** Null when the system could not finish. */
    got: Outcome | null;
    /** The outcome and the main reason are both right. */
    passed: boolean;
  }[];
}

/** 39 of 40 -> "97.5%". Only a perfect score is shown as 100%. */
export function percent(correct: number, total: number): string {
  if (total === 0) return "Not measured";
  return `${Math.floor((correct / total) * 1000) / 10}%`;
}
