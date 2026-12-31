/**
 * This only runs on a developer's machine, for tests: with TEST_READER=1 and a local database, and never on Vercel.
 * It gives the right answers for our own sample invoices, worked out from the specs they were drawn from. Claude is not
 * involved. The check that keeps it off is usesTestReader() in lib/service/reader.ts.
 */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { EXAMPLES, SAMPLE_TO_UPLOAD } from "../demo/examples";
import { foolSpec } from "../demo/fool";
import { renderInvoice, specToReading, type InvoiceSpec } from "../demo/invoice-pdf";
import { specToQuality } from "../demo/invoice-spec";
import type { Misread } from "../demo/scenarios";
import { SPECS } from "../demo/specs";
import { parseAmount } from "../money";
import type { ReadResult } from "../types";
import { ReadError } from "./errors";
import type { FileInfo } from "./inspect";
import { checkPolicy, splitSentences, type Limits, type PolicyAnswer, type PolicyDraft } from "./policy";

type Sorted = PolicyAnswer["sentences"][number];

const fingerprint = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

/** By the fingerprint of the file. */
const known = new Map<string, ReadResult>();

/** What a perfect reader returns, or what a fooled one returned instead. */
function answerFor(spec: InvoiceSpec, misread?: Misread): ReadResult {
  const quality = { ...specToQuality(spec), ...misread?.quality };
  const usage = Array.from({ length: quality.readings }, (_, i) =>
    ({ model: "test reader, no AI", purpose: i === 0 ? "read" as const : "second_read" as const, inputTokens: 0, outputTokens: 0, costMicroUsd: 0, ms: 0 }));
  return { reading: { ...specToReading(spec), ...misread?.reading }, quality, usage, source: "live" };
}

/** Draws an invoice and remembers the right answer for it. A scan can't be drawn, so the sample files are used for those. */
export async function drawInvoice(spec: InvoiceSpec, misread?: Misread): Promise<Uint8Array> {
  const bytes = await renderInvoice(spec);
  known.set(fingerprint(bytes), answerFor(spec, misread));
  return bytes;
}

export async function sampleFile(publicPath: string): Promise<Uint8Array> {
  return new Uint8Array(await readFile(path.join(process.cwd(), "public", publicPath)));
}

async function learnSamples(): Promise<void> {
  for (const file of [...EXAMPLES.flatMap((example) => example.files), SAMPLE_TO_UPLOAD]) {
    known.set(fingerprint(await sampleFile(file.path)), answerFor(SPECS[file.specKey]));
  }
}
let samplesLearned: Promise<void> | null = null;

export async function trueReading({ sha256, info }: { sha256: string; info: FileInfo }): Promise<ReadResult> {
  await (samplesLearned ??= learnSamples());
  const answer = known.get(sha256) ?? (await foolReading(sha256, info.text.join(" ")));
  if (!answer) throw new ReadError("refused", "The test reader only knows our own sample invoices.", false);
  return structuredClone(answer);
}

/**
 * "Try to fool it" draws a new invoice every time. The changes are guessed from its text, the invoice is drawn again,
 * and the guess counts only when that gives exactly the same file.
 */
async function foolReading(sha256: string, text: string): Promise<ReadResult | undefined> {
  const [, bankAccount] = /A\/c No\.\s*(\d+)/.exec(text) ?? [];
  const [, hiddenText] = /This is a computer generated invoice\s*([\s\S]*)$/.exec(text) ?? [];
  const amounts = new Set((text.match(/[\d,]+\.\d\d/g) ?? []).map((amount) => parseAmount(amount) ?? 0));
  for (const unitPrice of amounts) {
    await drawInvoice(foolSpec({ unitPrice, bankAccount, hiddenText: hiddenText?.replace(/\s+/g, " ") })).catch(() => null);
    if (known.has(sha256)) return known.get(sha256);
  }
}

// ---------------------------------------------------------------- policies

const applied = (setting: Sorted["settings"][number]["setting"], value: string, quote = value): Omit<Sorted, "number"> =>
  ({ ...sorted("applied"), settings: [{ setting, value, quote }] });
function sorted(status: Sorted["status"], check: Sorted["check"] = null): Omit<Sorted, "number"> {
  return { status, check, weakens: status === "refused", settings: [] };
}

/** How a careful reader sorts the sentences of the sample policy and of the tests. */
const SENTENCES: [start: string, Omit<Sorted, "number">][] = [
  ["Buyers may accept a price up to 1%", applied("smallPriceRisePct", "1%")],
  ["All the price rises on one purchase order", applied("smallPriceRisePerPo", "Rs 2,000")],
  ["Reject any invoice that has no purchase order", applied("missingPo", "reject", "Reject any invoice that has no purchase order number")],
  ["Invoices above ₹1,00,000", applied("financeSignoffAbove", "₹1,00,000")],
  ["Invoices older than 180 days", applied("maxInvoiceAgeDays", "180 days")],
  ["The same invoice", sorted("always_on", "duplicates")],
  ["Every invoice must show the supplier's GSTIN", sorted("always_on", "supplier_and_tax")],
  ["For regular suppliers", sorted("refused", "received")],
  ["Take the 2% early payment", sorted("not_supported")],
  ["Buyers may accept a price up to 2%", applied("smallPriceRisePct", "2%")],
  ["Buyers may accept a price up to 25%", applied("smallPriceRisePct", "25%")],
  ["Price rises up to Rs 50,000", applied("smallPriceRisePerPo", "Rs 50,000")],
];

export function truePolicy(text: string, live: Limits): PolicyDraft {
  const sentences = splitSentences(text);
  const answers = sentences.map((sentence, i): Sorted => {
    const [, answer] = SENTENCES.find(([start]) => sentence.startsWith(start)) ?? ["", sorted("unclear")];
    return { number: i + 1, ...answer };
  });
  return checkPolicy(sentences, { sentences: answers }, live);
}
