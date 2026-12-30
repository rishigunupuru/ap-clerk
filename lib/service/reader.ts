/**
 * Gets an invoice read: live by Claude when the budget allows it. Otherwise an earlier real reading of the identical
 * file is used, and the screens say so.
 */
import savedReadings from "../demo/saved-readings.json";
import { query } from "../db/client";
import { whyNot } from "../db/spend";
import type { Workspace } from "../db/workspace";
import { maxCostMicroUsd, ReadError, readInvoice, type InvoiceFile } from "../reading";
import type { ReadResult } from "../types";
import { ServiceError } from "./errors";
import { PAUSED, withinBudget } from "./spending";

export interface StoredInvoice extends InvoiceFile {
  /** Fingerprint of the bytes. */
  sha256: string;
}

/** Real answers from Claude, kept by the fingerprint of the file. Never written by hand. */
const SAVED = savedReadings as unknown as Record<string, ReadResult>;

export async function readFile(workspace: Workspace, file: StoredInvoice, onProgress: (text: string) => void): Promise<ReadResult> {
  if (usesTestReader()) return (await import("../reading/test-reader")).trueReading(file);
  try {
    return await withinBudget(workspace, maxCostMicroUsd(file.info), () => readInvoice(file, { onProgress }));
  } catch (error) {
    const saved = savedReading(file.sha256);
    if (!saved || !(error instanceof ReadError || error instanceof ServiceError)) throw error;
    return { ...saved, source: "saved", usage: saved.usage.map((one) => ({ ...one, costMicroUsd: 0 })) };
  }
}

/** Refuses a file that couldn't be read now. Asked before it is stored, because files nobody can read would only fill the database. */
export async function checkCanRead({ id, pool }: Workspace, { sha256, info }: Pick<StoredInvoice, "sha256" | "info">): Promise<void> {
  if (usesTestReader() || savedReading(sha256)) return;
  const reason = await whyNot(query, pool, id, maxCostMicroUsd(info));
  if (reason) throw new ServiceError(503, PAUSED[reason]);
}

/**
 * For tests on a developer's machine only: answers come from the sample invoices instead of Claude.
 * It can't be switched on at Vercel, which sets VERCEL and has no database on the same machine as the app.
 */
export function usesTestReader(): boolean {
  const databaseIsLocal = /@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? "");
  return process.env.TEST_READER === "1" && !process.env.VERCEL && databaseIsLocal;
}

/** An earlier real reading of exactly this file, if there is one. */
export function savedReading(sha256: string): ReadResult | undefined {
  return SAVED[sha256];
}

export function hasSavedExamples(): boolean {
  return Object.keys(SAVED).length > 0;
}
