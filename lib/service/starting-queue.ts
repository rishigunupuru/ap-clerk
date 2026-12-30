/**
 * The queue a new visitor starts with: the example invoices, decided by the real rules. What Claude read, how long it
 * took and what it cost come from saved real readings. An invoice without a saved reading is left out, never made up.
 */
import { createHash } from "node:crypto";
import { resultOf } from "../db/decisions";
import { selectFacts } from "../db/facts";
import type { QueuedInvoice } from "../db/starting-queue";
import { storable } from "../db/storable";
import { DEFAULT_SETTINGS, PURCHASE_ORDERS, RECEIPTS, SERVICE_CONFIRMATIONS, VENDORS } from "../demo/data";
import { EXAMPLES, type ExampleFile } from "../demo/examples";
import { PAST_AS_OTHERS } from "../demo/past-facts";
import { evaluate } from "../rules";
import type { ReadResult } from "../types";
import { savedReading } from "./reader";
import { arrived, howItWasRead, whatWasRead } from "./reading-words";
import { readSample } from "./samples";
import { checkStages, decidedBy, receiveStage, stage } from "./stages";

/** Every workspace starts the same way, so one copy is kept per day. The day matters because the rules look at it. */
let latest: { today: string; queue: Promise<QueuedInvoice[]> } | null = null;

export function startingQueue(today: string): Promise<QueuedInvoice[]> {
  if (latest?.today !== today) {
    latest = { today, queue: decideAll(today) };
    latest.queue.catch(() => { latest = null; });
  }
  return latest.queue;
}

async function decideAll(today: string): Promise<QueuedInvoice[]> {
  const files = EXAMPLES.flatMap((example) => example.files.map((file) => ({ exampleKey: example.key, file })));
  const opened = await Promise.all(files.map(async ({ exampleKey, file }) => ({ exampleKey, ...(await openFile(file)) })));

  // One after the other, so each invoice sees the ones that came before it.
  const invoices = [...PAST_AS_OTHERS];
  return opened.flatMap(({ exampleKey, file, bytes, sha256, ms, read }) => {
    if (!read) return [];
    const started = performance.now();
    const id = `start-${file.specKey}`;
    const seq = invoices.length + 1;
    const facts = selectFacts(
      { runId: id, seq, sha256, today, settings: DEFAULT_SETTINGS, reading: read.reading, quality: read.quality, decisions: [] },
      { vendors: VENDORS, orders: PURCHASE_ORDERS, receipts: RECEIPTS, serviceConfirmations: SERVICE_CONFIRMATIONS, invoices });
    const decision = evaluate(facts);
    invoices.push({ runId: id, seq, sha256, ...resultOf(facts, decision) });

    // A scan is read twice at the same time, so the slower reading is the one that counts.
    const readMs = Math.max(...read.usage.map((one) => one.ms));
    const rulesMs = Math.ceil(performance.now() - started);
    const how = howItWasRead(read.quality);
    return [{
      id, exampleKey, file: { name: file.name, samplePath: file.path, sha256 }, read, facts, decision,
      stages: [
        receiveStage("application/pdf", read.quality.pages, bytes, ms),
        stage("read", "done", `${how}. ${whatWasRead(read)}.`, readMs),
        ...checkStages(decision, rulesMs),
      ],
      events: [
        arrived(file.name, read.quality.pages),
        { whoKind: "ai", who: "Claude", text: `${how}. This was read before your visit, and the saved reading is used here.` },
        decidedBy(decision),
      ],
      finishedInMs: ms + readMs + rulesMs,
    }];
  });
}

async function openFile(file: ExampleFile) {
  const started = performance.now();
  const bytes = await readSample(file.path);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const saved = savedReading(sha256);
  const read: ReadResult | null = saved ? { ...storable(saved), source: "saved" } : null;
  return { file, bytes: bytes.length, sha256, ms: Math.ceil(performance.now() - started), read };
}
