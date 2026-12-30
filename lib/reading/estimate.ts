/**
 * The most a call to Claude could cost. The app sets this much aside before calling, so a spending limit
 * can never be passed. The real cost, which is far lower, replaces it afterwards.
 */
import { MAX_OUTPUT_TOKENS, MAX_TRIES } from "./claude";
import { costMicroUsd, policyModel, readerModel, secondReaderModel } from "./cost";
import type { FileInfo } from "./inspect";

/** Our instructions and the list of fields, rounded up. */
const INSTRUCTION_TOKENS = 5_000;
/** Claude sees each page as a picture, and never counts more than this for one picture. */
const PICTURE_TOKENS = 4_784;

export function maxCostMicroUsd({ pages, text, isScan }: FileInfo): number {
  // A token is usually 3 or 4 characters. Counting one token per character is always enough.
  const inputTokens = INSTRUCTION_TOKENS + pages * PICTURE_TOKENS + text.join("").length;
  return mostFor(readerModel(), inputTokens) + (isScan ? mostFor(secondReaderModel(), inputTokens) : 0);
}

export function maxPolicyCostMicroUsd(policyText: string): number {
  return mostFor(policyModel(), INSTRUCTION_TOKENS + policyText.length);
}

function mostFor(model: string, inputTokens: number): number {
  return MAX_TRIES * costMicroUsd(model, inputTokens, MAX_OUTPUT_TOKENS);
}
