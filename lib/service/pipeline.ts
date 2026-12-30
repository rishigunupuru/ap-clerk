/**
 * Takes stored invoices through the stages: read, then check and decide. Several invoices run at the same time.
 * Each stage is saved when it starts and when it ends, so the page can be reopened at any moment.
 */
import { query, tx } from "../db/client";
import { addEvent } from "../db/events";
import { failRun, saveReading, saveStage } from "../db/runs";
import type { Workspace } from "../db/workspace";
import { formatRupees } from "../money";
import { ReadError } from "../reading";
import type { ReadResult, Stage, StreamEvent } from "../types";
import { checkWithOthers, lockInvoice } from "./decide";
import { ServiceError } from "./errors";
import type { Received } from "./intake";
import { readFile } from "./reader";
import { stage } from "./stages";

type Emit = (event: StreamEvent) => void;

/** Never throws: an invoice that can't be finished says so itself. */
export async function processAll(workspace: Workspace, received: Received[], emit: Emit): Promise<void> {
  received.forEach(({ runId, fileName }, index) => emit({ type: "run", runId, fileName, index, count: received.length }));
  await Promise.all(received.map((one) => processOne(workspace, one, emit)));
}

async function processOne(workspace: Workspace, { runId, file, receive }: Received, emit: Emit): Promise<void> {
  const ws = workspace.id;
  const tell = (one: Stage) => emit({ type: "stage", runId, stage: one });
  const show = async (one: Stage) => {
    await saveStage(query, ws, runId, one);
    tell(one);
  };

  let current: "read" | "check_reading" = "read";
  try {
    await show(receive);
    const started = Date.now();
    await show(stage("read", "running"));
    const result = await readFile(workspace, file, (progress) => tell(stage("read", "running", `${progress}.`)));
    await saveReading(query, ws, runId, result);
    await addEvent(query, ws, { runId, whoKind: "ai", who: "Claude", text: `${howItWasRead(result)}.` });
    await show(stage("read", "done", describeReading(result), Date.now() - started));

    current = "check_reading";
    await show(stage("check_reading", "running"));
    const { own } = await tx(async (q) => {
      const run = await lockInvoice(q, ws, runId);
      const name = result.reading.invoiceNumber.value ?? "Another invoice";
      return checkWithOthers(q, ws, run, { trigger: "The invoice arrived", event: null },
        { trigger: `${name} arrived`, event: { whoKind: "system", who: "AP Clerk", text: `${name} arrived.` } });
    });
    own.stages.forEach(tell);
    emit({ type: "done", runId, state: "finished", outcome: own.after, sentence: own.sentence });
  } catch (error) {
    const message = messageFor(error);
    // If the database itself is down, this fails too. The run is then marked as failed later, by failStuckRuns().
    await failRun(query, ws, runId, message).catch(() => {});
    await show(stage(current, "error", message)).catch(() => {});
    emit({ type: "done", runId, state: "could_not_finish", outcome: null, sentence: message });
  }
}

function messageFor(error: unknown): string {
  if (error instanceof ReadError || error instanceof ServiceError) return error.message;
  console.error("An invoice could not be finished", error);
  return "Something went wrong on our side. The invoice is kept, so you can try again.";
}

function howItWasRead({ source, quality: { pages, readings } }: ReadResult): string {
  if (source === "saved") return "Live reading wasn't possible, so an earlier real reading of this same file was used";
  const size = pages === 1 ? "1 page" : `${pages} pages`;
  return readings === 2 ? `Read ${size} twice, because it is a scan` : `Read ${size}`;
}

/** "Read 1 page. 1 line, ₹89,680 in total." */
function describeReading(result: ReadResult): string {
  const { lines, total } = result.reading;
  const count = lines.length === 1 ? "1 line" : `${lines.length} lines`;
  return `${howItWasRead(result)}. ${count}, ${total.value === null ? "no total found" : `${formatRupees(total.value)} in total`}.`;
}
