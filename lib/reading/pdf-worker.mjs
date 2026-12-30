/** Opens one PDF in a thread of its own and sends back what is in it. inspect.ts starts this thread, and stops it when it takes too long. */
import { parentPort, workerData } from "node:worker_threads";
import { extractText, getDocumentProxy, inspectPages } from "unpdf";

/** @returns {Promise<import("./inspect").PdfAnswer>} */
async function openPdf({ bytes, maxPages }) {
  try {
    const pdf = await getDocumentProxy(bytes);
    if (pdf.numPages > maxPages) return { problem: null, pageCount: pdf.numPages, text: [], pages: [] };
    const { text } = await extractText(pdf);
    const { pages } = await inspectPages(pdf);
    return { problem: null, pageCount: pdf.numPages, text, pages };
  } catch (error) {
    return { problem: error.name === "PasswordException" ? "locked" : "broken" };
  }
}

parentPort.postMessage(await openPdf(workerData));
