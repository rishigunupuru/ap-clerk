/**
 * Looks at an uploaded file before any money is spent on reading it: is it allowed, how many pages does it have,
 * what text does it carry, and is it a scan? No AI here.
 */
import { extractText, getDocumentProxy, inspectPages } from "unpdf";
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

async function inspectPdf(bytes: Uint8Array): Promise<FileInfo> {
  try {
    // The PDF library empties the array it is given, so it gets a copy.
    const pdf = await getDocumentProxy(bytes.slice());
    if (pdf.numPages > MAX_PAGES) {
      throw new ReadError("too_many_pages", `This PDF has ${pdf.numPages} pages. The limit is ${MAX_PAGES}.`, false);
    }
    const { text } = await extractText(pdf);
    const { pages } = await inspectPages(pdf);
    await pdf.loadingTask.destroy();

    const visible = pages.map((page) => page.textLength - page.invisibleTextLength);
    const hasPicturePage = pages.some((page, i) => page.imageCount > 0 && visible[i] < FEW_CHARACTERS);
    const hasNoText = visible.reduce((sum, count) => sum + count, 0) < FEW_CHARACTERS;
    return { pages: pdf.numPages, text, isScan: hasPicturePage || hasNoText };
  } catch (error) {
    if (error instanceof ReadError) throw error;
    if (error instanceof Error && error.name === "PasswordException") {
      throw new ReadError("locked", "This PDF is locked with a password. Save a copy without the password and upload that.", false);
    }
    throw new ReadError("broken", "This file could not be opened as a PDF. It may be damaged. Ask for a new copy.", false);
  }
}

/** JPEG and PNG files always start with the same few bytes, whatever the file is called. */
function looksLikeImage(bytes: Uint8Array, mime: Mime): boolean {
  const start = mime === "image/png" ? [0x89, 0x50, 0x4e, 0x47] : [0xff, 0xd8, 0xff];
  return start.every((byte, i) => bytes[i] === byte);
}
