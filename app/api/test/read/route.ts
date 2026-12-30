/** Reads one file and returns exactly what Claude saw. Used to score the reader. Needs the testing code. */
import { timingSafeEqual } from "node:crypto";
import { readInvoice, ReadError, type Mime } from "@/lib/reading";

export const maxDuration = 300;

const TYPES: Mime[] = ["application/pdf", "image/jpeg", "image/png"];

export async function POST(request: Request) {
  if (!hasTestingCode(request)) return Response.json({ message: "Not found" }, { status: 404 });
  const mime = TYPES.find((type) => type === request.headers.get("content-type"));
  if (!mime) return Response.json({ message: "Send a PDF, JPG or PNG" }, { status: 400 });

  const first = request.headers.get("x-model");
  const second = request.headers.get("x-second-model") ?? first;
  try {
    const bytes = new Uint8Array(await request.arrayBuffer());
    const models = first && second ? { first, second } : undefined;
    return Response.json(await readInvoice({ bytes, mime }, { models }));
  } catch (error) {
    if (!(error instanceof ReadError)) throw error;
    return Response.json({ message: error.message, kind: error.kind, spent: error.spent }, { status: 502 });
  }
}

function hasTestingCode(request: Request): boolean {
  const expected = Buffer.from(process.env.TESTING_CODE ?? "");
  const given = Buffer.from(request.headers.get("x-testing-code") ?? "");
  return expected.length > 0 && given.length === expected.length && timingSafeEqual(given, expected);
}
