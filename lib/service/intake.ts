/**
 * Turns what the visitor sent into stored files and new runs, before anything is read.
 * There are three ways in: their own file, an example (one or several files), or an invoice from "Try to fool it".
 */
import { createHash } from "node:crypto";
import { tx } from "../db/client";
import { addDocument, type StoredFile } from "../db/documents";
import { addEvent } from "../db/events";
import { countUploads, createRun } from "../db/runs";
import { clearExample, lockWorkspace, type Workspace } from "../db/workspace";
import { EXAMPLES } from "../demo/examples";
import { FOOL_KEY, foolSpec, type FoolEdits } from "../demo/fool";
import { renderInvoice } from "../demo/invoice-pdf";
import { inspectFile, type Mime } from "../reading";
import type { Stage } from "../types";
import { ServiceError } from "./errors";
import { checkCanRead, type StoredInvoice } from "./reader";
import { arrived } from "./reading-words";
import { readSample } from "./samples";
import { receiveStage } from "./stages";

export interface Upload { fileName: string; mime: Mime; bytes: Uint8Array }
export type RunRequest = { upload: Upload } | { example: string; again?: boolean } | { fool: FoolEdits };

/** An invoice that is stored and waits to be read. */
export interface Received {
  runId: string;
  fileName: string;
  file: StoredInvoice;
  /** The first stage, already done. */
  receive: Stage;
}

/** A visitor may keep this many files of their own. Each can be 4 MB. */
const MAX_UPLOADS = 20;

type Sent = Upload & { samplePath?: string };

/** Files are checked before anything is cleared or stored, so one that can't be used leaves no trace. */
export async function receive(workspace: Workspace, request: RunRequest): Promise<Received[]> {
  const { files, exampleKey, ordersToClear } = await filesOf(request);
  const checked = await Promise.all(files.map((file) => check(workspace, file)));
  const ws = workspace.id;
  return tx(async (q) => {
    // Everything a visitor sends waits here for its turn. So two starts of one example leave one copy, not two.
    await lockWorkspace(q, ws);
    if (exampleKey === null && (await countUploads(q, ws)) >= MAX_UPLOADS) {
      throw new ServiceError(400, `You have sent ${MAX_UPLOADS} files of your own, which is as many as this demo keeps. Reset the demo to make room.`);
    }
    if (exampleKey !== null && ordersToClear) await clearExample(q, ws, exampleKey, ordersToClear);

    const received: Received[] = [];
    for (const { fileName, mime, bytes, sha256, info, ms, samplePath } of checked) {
      const { pages } = info;
      const content = samplePath ? { samplePath } : { bytes };
      const documentId = await addDocument(q, ws, { fileName, mime, sha256, pages, content });
      const runId = await createRun(q, ws, { documentId, exampleKey, receivedInMs: ms });
      await addEvent(q, ws, { runId, ...arrived(fileName, pages) });
      received.push({ runId, fileName, file: { bytes, mime, sha256, info }, receive: receiveStage(mime, pages, bytes.length, ms) });
    }
    return received;
  });
}

/** `ordersToClear` are put back to how they were. It is null when the earlier copy should stay. */
async function filesOf(request: RunRequest): Promise<{ files: Sent[]; exampleKey: string | null; ordersToClear: string[] | null }> {
  if ("upload" in request) return { files: [request.upload], exampleKey: null, ordersToClear: null };

  if ("fool" in request) {
    const spec = foolSpec(request.fool);
    const file: Sent = { fileName: `${spec.number!.replace("/", "-")}.pdf`, mime: "application/pdf", bytes: await renderInvoice(spec) };
    return { files: [file], exampleKey: FOOL_KEY, ordersToClear: [spec.poNumber!] };
  }

  const example = EXAMPLES.find((one) => one.key === request.example);
  if (!example) throw new ServiceError(404, "There is no such example.");
  const files = await Promise.all(example.files.map(async ({ name, path: samplePath }): Promise<Sent> =>
    ({ fileName: name, mime: "application/pdf", bytes: await readSample(samplePath), samplePath })));
  return { files, exampleKey: example.key, ordersToClear: request.again ? null : example.poNumbers };
}

async function check(workspace: Workspace, file: Sent) {
  const started = Date.now();
  const info = await inspectFile(file.bytes, file.mime);
  const checked = { ...file, info, ms: Date.now() - started, sha256: createHash("sha256").update(file.bytes).digest("hex") };
  // Samples take no space, and they have a saved reading for when live reading is paused.
  if (!file.samplePath) await checkCanRead(workspace, checked);
  return checked;
}

/** The bytes of a stored file. Samples are read from the public folder and not copied into the database. */
export async function bytesOf(file: StoredFile): Promise<Uint8Array> {
  return file.bytes ?? readSample(file.samplePath!);
}
