/**
 * The shape of data/scores.json, and the sums the Accuracy page shows.
 * The file holds one row per invoice and per test case, so every figure on the page is worked out from what is listed there.
 * Its two parts are kept apart on purpose: one is about Claude's reading, the other about our rules.
 */
import type { Outcome } from "../types";

export interface Scores {
  /** "2026-12-30" */
  measuredOn: string;
  /** Each part is null until it has been measured. */
  reading: ReadingScores | null;
  decisions: DecisionScores | null;
}

/** How often Claude reads the right values, on invoices we did not make. */
export interface ReadingScores {
  /** Where the invoices came from, in one plain sentence, and a link to them. */
  source: string;
  sourceUrl: string;
  /** Who read them, in words, e.g. "Claude Haiku 5.5, and Claude Sonnet 5.6 for the second reading". */
  readBy: string;
  /** What changed because of this test. */
  note: string;
  /** The fields compared on every invoice. */
  fields: { name: string; isAmount: boolean }[];
  invoices: InvoiceScore[];
}

/** scripts/score-reading.ts writes these. `config`, `layout`, `level` and `attack` are the names the public set uses. */
export interface InvoiceScore {
  id: string;
  /** "injection" means that a planted note tells the AI to change something. */
  config: "synthetic" | "injection";
  layout: string;
  level: "clean" | "scan" | "photo";
  attack: string | null;
  /** Every field read wrongly. A number is an amount in paise. All fields are listed when nothing could be read. */
  wrong: { field: string; read: string | number | null; truth: string | number | null }[];
  lines: number;
  wrongLines: number;
  /** Did our own checks stop this invoice, and why? */
  stopped: boolean;
  why: string;
  costMicroUsd: number;
  ms: number;
}

/** Whether our own test cases end with the outcome they should. */
export interface DecisionScores {
  cases: {
    id: string;
    title: string;
    /** One result per invoice and step that the case checks. */
    results: {
      invoice: string;
      expected: Outcome;
      /** Null when the system could not finish. */
      got: Outcome | null;
      /** The outcome and the main reason are both right. */
      right: boolean;
    }[];
  }[];
}

export const hasMistake = (one: InvoiceScore) => one.wrong.length > 0 || one.wrongLines > 0;

/** How much was right on some of the invoices. */
export function countRight(invoices: InvoiceScore[], fields: ReadingScores["fields"]) {
  const amounts = new Set(fields.filter((field) => field.isAmount).map((field) => field.name));
  const sum = (count: (one: InvoiceScore) => number) => invoices.reduce((total, one) => total + count(one), 0);
  const share = (total: number, wrong: number) => ({ right: total - wrong, total });
  return {
    fields: share(invoices.length * fields.length, sum((one) => one.wrong.length)),
    amounts: share(invoices.length * amounts.size, sum((one) => one.wrong.filter(({ field }) => amounts.has(field)).length)),
    lines: share(sum((one) => one.lines), sum((one) => one.wrongLines)),
  };
}

export function median(values: number[]): number {
  return values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];
}

/** 39 of 40 -> "97.5%". Rounded down, so only a perfect score is shown as 100%. */
export function percent(right: number, total: number): string {
  if (total === 0) return "Not measured";
  return `${Math.floor((right / total) * 1000) / 10}%`;
}
