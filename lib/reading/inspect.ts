/**
 * Looks at an uploaded file before any money is spent on reading it: is it allowed, how many pages does it have,
 * what text does it carry, and is it a scan? No AI here.
 */
import { once } from "node:events";
import path from "node:path";
import { Worker } from "node:worker_threads";
import type { PageInspection } from "unpdf";
import { ReadError } from "./errors";

export type Mime = "application/pdf" | "image/jpeg" | "image/png";

export interface FileInfo {
  pages: number;
  /** The PDF's own text, one entry per page. Includes text that can't be seen, such as white on white. */
  text: string[];
  /** True for photos, and for PDFs that are only pictures of pages. */
  isScan: boolean;
}

const MAX_PAGES = 15;
const MAX_MB = 4;
/** Our samples take a third of a second. The heaviest honest file we could make, 15 colour scans at 300 dpi, takes 4 to 5. */
const MAX_SECONDS = 8;
const MAX_MEMORY_MB = 256;
/** A page with fewer visible characters than this has no real text. A scanning app's footer is shorter. */
const FEW_CHARACTERS = 100;

export async function inspectFile(bytes: Uint8Array, mime: Mime): Promise<FileInfo> {
  const megabytes = bytes.length / (1024 * 1024);
  if (megabytes > MAX_MB) {
    throw new ReadError("too_big", `This file is ${megabytes.toFixed(1)} MB. The limit is ${MAX_MB} MB.`, false);
  }
  if (mime === "application/pdf") return inspectPdf(bytes);
  if (!looksLikeImage(bytes, mime)) {
    throw new ReadError("broken", `This file could not be opened as a ${mime === "image/png" ? "PNG" : "JPEG"} picture. Save it again and upload the new copy.`, false);
  }
  return { pages: 1, text: [""], isScan: true };
}

const CANNOT_OPEN = {
  locked: "This PDF is locked with a password. Save a copy without the password and upload that.",
  broken: "This file could not be opened as a PDF. It may be damaged. Ask for a new copy.",
};

async function inspectPdf(bytes: Uint8Array): Promise<FileInfo> {
  const answer = await openInThread({ bytes, maxPages: MAX_PAGES });
  if (answer.problem !== null) throw new ReadError(answer.problem, CANNOT_OPEN[answer.problem], false);
  const { pageCount, text, pages } = answer;
  if (pageCount > MAX_PAGES) {
    throw new ReadError("too_many_pages", `This PDF has ${pageCount} pages. The limit is ${MAX_PAGES}.`, false);
  }
  const visible = pages.map((page) => page.textLength - page.invisibleTextLength);
  const hasPicturePage = pages.some((page, i) => page.imageCount > 0 && visible[i] < FEW_CHARACTERS);
  const hasNoText = visible.reduce((sum, count) => sum + count, 0) < FEW_CHARACTERS;
  return { pages: pageCount, text, isScan: hasPicturePage || hasNoText };
}

/** What the thread in pdf-worker.mjs gets, and what it sends back. */
export interface PdfJob { bytes: Uint8Array; maxPages: number }
export type PdfAnswer =
  // `text` and `pages` are empty when there are more pages than allowed.
  | { problem: null; pageCount: number; text: string[]; pages: PageInspection[] }
  | { problem: "locked" | "broken" };

const WORKER_FILE = path.join(/* turbopackIgnore: true */ process.cwd(), "lib", "reading", "pdf-worker.mjs");

/**
 * A PDF of 3 KB can hold drawings inside drawings that take hours to go through, and nobody else would be served meanwhile.
 * A thread leaves the server free for others, and it can be stopped at any moment. A timer alone could not do that.
 */
async function openInThread(job: PdfJob): Promise<PdfAnswer> {
  const thread = new Worker(WORKER_FILE, { workerData: job, resourceLimits: { maxOldGenerationSizeMb: MAX_MEMORY_MB } });
  // An error that comes after we stopped listening would otherwise stop the whole server.
  thread.on("error", () => {});
  try {
    const [answer] = await once(thread, "message", { signal: AbortSignal.timeout(MAX_SECONDS * 1000) });
    return answer;
  } catch (error) {
    const { name, code } = error as { name?: string; code?: string };
    // Anything else, such as a thread that can't start, is our own fault and not the file's.
    if (name !== "AbortError" && code !== "ERR_WORKER_OUT_OF_MEMORY") throw error;
    throw new ReadError("too_slow", "This PDF took too long to open, so it was stopped. Print it to a new PDF and upload that one.", false);
  } finally {
    await thread.terminate();
  }
}

/** JPEG and PNG files always start with the same few bytes, whatever the file is called. */
function looksLikeImage(bytes: Uint8Array, mime: Mime): boolean {
  const start = mime === "image/png" ? [0x89, 0x50, 0x4e, 0x47] : [0xff, 0xd8, 0xff];
  return start.every((byte, i) => bytes[i] === byte);
}
