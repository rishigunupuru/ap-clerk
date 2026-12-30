/**
 * Starts one or more invoices and streams their progress, one line of JSON per step.
 * If the visitor closes the page, the work still finishes, and opening the invoice shows the result.
 */
import { after, type NextRequest } from "next/server";
import { deleteOldWorkspaces } from "@/lib/db/workspace";
import type { Mime } from "@/lib/reading";
import { ServiceError } from "@/lib/service/errors";
import { receive, type RunRequest } from "@/lib/service/intake";
import { processAll } from "@/lib/service/pipeline";
import type { StreamEvent } from "@/lib/types";
import { startBody } from "../_lib/bodies";
import { handle, readBody } from "../_lib/handle";

/** Seconds. Claude gets up to 110 for one reading. */
export const maxDuration = 300;

const TYPES: Mime[] = ["application/pdf", "image/jpeg", "image/png"];
const KEEP_DAYS = 7;

export const POST = handle(async (request, workspace) => {
  const received = await receive(workspace.id, await readRequest(request));
  const { stream, emit, close } = lineStream();
  // Without after(), the server could be stopped as soon as the visitor leaves.
  after(processAll(workspace, received, emit).finally(close));
  after(() => deleteOldWorkspaces(KEEP_DAYS));
  // "no-transform" stops servers in between from holding lines back to compress them.
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform" } });
});

async function readRequest(request: NextRequest): Promise<RunRequest> {
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data")) return readBody(request, startBody);
  const file = (await request.formData()).get("file");
  if (!(file instanceof File) || file.size === 0) throw new ServiceError(400, "Choose a file first.");
  const mime = TYPES.find((type) => type === file.type);
  if (!mime) throw new ServiceError(400, `${file.name} isn't a PDF, JPG or PNG. Choose one of those.`);
  return { upload: { fileName: file.name.slice(-120), mime, bytes: new Uint8Array(await file.arrayBuffer()) } };
}

function lineStream() {
  let controller: ReadableStreamDefaultController<Uint8Array> | null = null;
  const stream = new ReadableStream<Uint8Array>({
    start(opened) { controller = opened; },
    // The visitor left. From now on nobody is listening.
    cancel() { controller = null; },
  });
  const encoder = new TextEncoder();
  return {
    stream,
    emit: (event: StreamEvent) => controller?.enqueue(encoder.encode(`${JSON.stringify(event)}\n`)),
    close: () => controller?.close(),
  };
}
