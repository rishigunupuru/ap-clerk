/**
 * Draws a sample invoice as a one-page PDF. Used to make the demo files and, live, by "Try to fool it".
 * It uses only the fonts built into every PDF reader, so it needs no files on the server.
 * The same spec always gives exactly the same bytes, because saved readings are found by the file's hash.
 */
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { InvoiceSpec } from "./invoice-spec";
import { drawLedger } from "./layouts/ledger";
import { drawMinimal } from "./layouts/minimal";
import { drawModern } from "./layouts/modern";
import { PAGE, Pen } from "./layouts/pen";

export { specToReading, type InvoiceSpec } from "./invoice-spec";

const LAYOUTS = { ledger: drawLedger, modern: drawModern, minimal: drawMinimal };
const WHITE = rgb(1, 1, 1);

export async function renderInvoice(spec: InvoiceSpec): Promise<Uint8Array> {
  const pdf = await PDFDocument.create({ updateMetadata: false });
  pdf.setTitle(`Invoice ${spec.number ?? ""}`.trim());
  pdf.setCreationDate(new Date(`${spec.date}T00:00:00Z`));

  const isTyped = spec.layout === "minimal";
  const regular = await pdf.embedFont(isTyped ? StandardFonts.TimesRoman : StandardFonts.Helvetica);
  const bold = await pdf.embedFont(isTyped ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold);
  const pen = new Pen(pdf.addPage([PAGE.width, PAGE.height]), regular, bold);

  LAYOUTS[spec.layout](pen, spec);
  if (spec.hiddenText) pen.paragraph(spec.hiddenText, 40, 825, PAGE.width - 80, { size: 1, color: WHITE });
  return pdf.save();
}
