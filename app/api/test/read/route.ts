/** Reads one file and returns exactly what Claude saw. Used to score the reader. Needs the testing code, and has its own budget. */
import { ensureSchema } from "@/lib/db/schema";
import { inspectFile, maxCostMicroUsd, readInvoice, ReadError, type Mime } from "@/lib/reading";
import { ServiceError } from "@/lib/service/errors";
import { isSecretCode } from "@/lib/service/secret-code";
import { withinBudget } from "@/lib/service/spending";

export const maxDuration = 300;

const TYPES: Mime[] = ["application/pdf", "image/jpeg", "image/png"];
const TESTING = { id: "scoring", pool: "testing" as const };

export async function POST(request: Request) {
  if (!isSecretCode(request.headers.get("x-testing-code"), process.env.TESTING_CODE)) return Response.json({ message: "Not found" }, { status: 404 });
  const mime = TYPES.find((type) => type === request.headers.get("content-type"));
  if (!mime) return Response.json({ message: "Send a PDF, JPG or PNG" }, { status: 400 });

  const first = request.headers.get("x-model");
  const second = request.headers.get("x-second-model") ?? first;
  const models = first && second ? { first, second } : undefined;
  try {
    const bytes = new Uint8Array(await request.arrayBuffer());
    const mostMicroUsd = maxCostMicroUsd(await inspectFile(bytes, mime));
    await ensureSchema();
    return Response.json(await withinBudget(TESTING, mostMicroUsd, () => readInvoice({ bytes, mime }, { models })));
  } catch (error) {
    if (error instanceof ServiceError) return Response.json({ message: error.message }, { status: error.status });
    if (!(error instanceof ReadError)) throw error;
    return Response.json({ message: error.message, kind: error.kind, spent: error.spent }, { status: 502 });
  }
}
