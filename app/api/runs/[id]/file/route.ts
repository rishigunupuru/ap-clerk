/** The invoice file itself, only for the visitor it belongs to. */
import { query } from "@/lib/db/client";
import { getDocument } from "@/lib/db/documents";
import { getRun } from "@/lib/db/runs";
import { noSuchInvoice } from "@/lib/service/errors";
import { bytesOf } from "@/lib/service/intake";
import { handle } from "../../../_lib/handle";

export const GET = handle<{ id: string }>(async (_request, workspace, { id }) => {
  const run = await getRun(query, workspace.id, id);
  const file = run?.file && (await getDocument(query, workspace.id, run.file.id));
  if (!file) throw noSuchInvoice();
  return new Response(Buffer.from(await bytesOf(file)), {
    headers: {
      "Content-Type": file.mime,
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
      // The browser must not guess another type for a file a visitor uploaded.
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=3600",
    },
  });
});
