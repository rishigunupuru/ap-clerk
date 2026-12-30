/**
 * Turns what the visitor sent into stored files and new runs, before anything is read.
 * There are three ways in: their own file, an example (one or several files), or an invoice from "Try to fool it".
 */
import { createHash } from "node:crypto";
import { readFile as readFromDisk } from "node:fs/promises";
import path from "node:path";
import { tx } from "../db/client";
import { addDocument, type StoredFile } from "../db/documents";
import { addEvent } from "../db/events";
import { createRun } from "../db/runs";
import { clearExample } from "../db/workspace";
import { EXAMPLES } from "../demo/examples";
import { FOOL_KEY, foolSpec, type FoolEdits } from "../demo/fool";
import { renderInvoice } from "../demo/invoice-pdf";
import { inspectFile, type Mime } from "../reading";
import type { Stage } from "../types";
import { ServiceError } from "./errors";
import type { InvoiceFile } from "./reader";
import { stage } from "./stages";

export interface Upload { fileName: string; mime: Mime; bytes: Uint8Array }
export type RunRequest = { upload: Upload } | { example: string; again?: boolean } | { fool: FoolEdits };

/** An invoice that is stored and waits to be read. */
export interface Received {
  runId: string;
  fileName: string;
  file: InvoiceFile;
  /** The first stage, already done. */
  receive: Stage;
}

/** Files are checked before anything is cleared or stored, so one that can't be used leaves no trace. */
export async function receive(ws: string, request: RunRequest): Promise<Received[]> {
  if ("upload" in request) return store(ws, [request.upload], null);

  if ("fool" in request) {
    const spec = foolSpec(request.fool);
    const bytes = await renderInvoice(spec);
    await clearExample(ws, FOOL_KEY, [spec.poNumber!]);
    return store(ws, [{ fileName: `${spec.number!.replace("/", "-")}.pdf`, mime: "application/pdf", bytes }], FOOL_KEY);
  }

  const example = EXAMPLES.find((one) => one.key === request.example);
  if (!example) throw new ServiceError(404, "There is no such example.");
  const files = await Promise.all(example.files.map(async ({ name, path: samplePath }) =>
    ({ fileName: name, mime: "application/pdf" as const, bytes: await readSample(samplePath), samplePath })));
  if (!request.again) await clearExample(ws, example.key, example.poNumbers);
  return store(ws, files, example.key);
}

async function store(ws: string, uploads: (Upload & { samplePath?: string })[], exampleKey: string | null): Promise<Received[]> {
  const checked = await Promise.all(uploads.map(async (upload) => {
    const started = Date.now();
    const info = await inspectFile(upload.bytes, upload.mime);
    return { ...upload, info, ms: Date.now() - started, sha256: createHash("sha256").update(upload.bytes).digest("hex") };
  }));
  return tx(async (q) => {
    const received: Received[] = [];
    for (const { fileName, mime, bytes, sha256, info, ms, samplePath } of checked) {
      const { pages } = info;
      const content = samplePath ? { samplePath } : { bytes };
      const documentId = await addDocument(q, ws, { fileName, mime, sha256, pages, content });
      const runId = await createRun(q, ws, { documentId, exampleKey });
      const size = `${pages} ${pages === 1 ? "page" : "pages"}`;
      await addEvent(q, ws, { runId, whoKind: "system", who: "AP Clerk", text: `${fileName} arrived, ${size}.` });
      const kind = { "application/pdf": "PDF", "image/jpeg": "JPG", "image/png": "PNG" }[mime];
      const summary = `${kind}, ${size}, ${Math.ceil(bytes.length / 1024)} KB.`;
      received.push({ runId, fileName, file: { bytes, mime, sha256, info }, receive: stage("receive", "done", summary, ms) });
    }
    return received;
  });
}

/** The bytes of a stored file. Samples are read from the public folder and not copied into the database. */
export async function bytesOf(file: StoredFile): Promise<Uint8Array> {
  return file.bytes ?? readSample(file.samplePath!);
}

/** Written out like this, the build can see that these files must be shipped with the server. */
async function readSample(samplePath: string): Promise<Uint8Array> {
  return new Uint8Array(await readFromDisk(path.join(process.cwd(), "public", "samples", path.basename(samplePath))));
}
