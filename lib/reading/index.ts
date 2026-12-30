/**
 * Reads one invoice. This is the only place where AI touches an invoice, and Claude sees nothing but the file.
 * Scans and photos are read twice at the same time, because there is no text layer to check a quote against.
 */
import type Anthropic from "@anthropic-ai/sdk";
import type { AiUsage, ReadResult } from "../types";
import { askClaude } from "./claude";
import { toReading } from "./convert";
import { readerModel, secondReaderModel } from "./cost";
import { ReadError } from "./errors";
import type { FileInfo, Mime } from "./inspect";
import { FIRST_READING, SECOND_READING } from "./prompt";
import { disagreements, instructionText, otherAccountNumbers, quotesNotFound } from "./quality";
import { invoiceSchema, type InvoiceAnswer } from "./schema";

export { ReadError } from "./errors";
export { inspectFile, type FileInfo, type Mime } from "./inspect";
export { loosenedLimits, readPolicy, type PolicyDraft } from "./policy";
export { maxCostMicroUsd, maxPolicyCostMicroUsd } from "./estimate";

export interface InvoiceFile {
  bytes: Uint8Array;
  mime: Mime;
  /** What inspectFile() found. It has to run first, because the budget depends on it. */
  info: FileInfo;
}

interface ReadOptions {
  /** Called with a plain sentence for the live progress line. */
  onProgress?: (text: string) => void;
  /** Tests pass a client that never reaches the network. */
  client?: Anthropic;
  /** The scorecard uses this to compare models. Everyone else gets the usual ones. */
  models?: { first: string; second: string };
}

export async function readInvoice(file: InvoiceFile, { onProgress, client, models }: ReadOptions = {}): Promise<ReadResult> {
  const { pages, text, isScan } = file.info;
  const size = pages === 1 ? "1 page" : `${pages} pages`;
  onProgress?.(isScan ? `This is a scan, so Claude is reading it twice (${size})` : `Claude is reading ${size}`);

  const content = toContent(file);
  const read = (model: string, purpose: AiUsage["purpose"], instructions: string) =>
    askClaude({ model, purpose, instructions, content, schema: invoiceSchema, client });
  const [first, second] = await bothOrError([
    read(models?.first ?? readerModel(), "read", FIRST_READING),
    ...(isScan ? [read(models?.second ?? secondReaderModel(), "second_read", SECOND_READING)] : []),
  ]);

  const reading = toReading(first.answer);
  return {
    reading,
    quality: {
      isScan,
      pages,
      readings: second ? 2 : 1,
      quotesNotFound: isScan ? [] : quotesNotFound(first.answer, text),
      disagreements: second ? disagreements(reading, toReading(second.answer)) : [],
      otherAccountNumbers: otherAccountNumbers(text, reading),
      instructionText: instructionText(text),
    },
    usage: second ? [first.usage, second.usage] : [first.usage],
    source: "live",
  };
}

function toContent({ bytes, mime }: InvoiceFile): Anthropic.ContentBlockParam[] {
  const data = Buffer.from(bytes).toString("base64");
  const file: Anthropic.ContentBlockParam = mime === "application/pdf"
    ? { type: "document", source: { type: "base64", media_type: mime, data } }
    : { type: "image", source: { type: "base64", media_type: mime, data } };
  return [file, { type: "text", text: "Fill in the fields from this document." }];
}

type Answered = { answer: InvoiceAnswer; usage: AiUsage };

/** Waits for every reading. If one fails, the error still carries what the other one cost. */
async function bothOrError(readings: Promise<Answered>[]): Promise<Answered[]> {
  const results = await Promise.allSettled(readings);
  const done = results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
  const errors = results.flatMap((result) => (result.status === "rejected" ? [result.reason] : []));
  if (errors.length === 0) return done;

  const readErrors = errors.filter((error) => error instanceof ReadError);
  if (readErrors.length < errors.length) throw errors.find((error) => !(error instanceof ReadError));
  const { kind, message, canRetry } = readErrors[0];
  throw new ReadError(kind, message, canRetry, {
    usage: [...done.map((one) => one.usage), ...readErrors.flatMap((error) => error.spent.usage)],
    costKnown: readErrors.every((error) => error.spent.costKnown),
  });
}
