/** Test helpers: small PDFs, and a Claude client that answers from a list and never uses the network. */
import Anthropic from "@anthropic-ai/sdk";
import { PDFDocument, StandardFonts, TextRenderingMode, rgb, setTextRenderingMode } from "pdf-lib";
import type { InvoiceAnswer, LineAnswer, PrintedValue } from "../../lib/reading/schema";

interface Reply {
  status?: number;
  stop?: string;
  /** Sent as JSON, or as it is when it's already text. */
  body?: unknown;
  tokens?: [input: number, output: number];
}

/** The real SDK with a fake connection, so its own parsing, errors and retries are tested too. */
export function fakeClaude(...replies: (Reply | ((request: Anthropic.MessageCreateParams) => Reply))[]) {
  const requests: Anthropic.MessageCreateParamsNonStreaming[] = [];
  const client = new Anthropic({
    apiKey: "sk-test-secret",
    fetch: async (_url, init) => {
      const request = JSON.parse(String(init?.body));
      const next = replies[Math.min(requests.length, replies.length - 1)];
      requests.push(request);
      const { status = 200, stop = "end_turn", body = {}, tokens = [1000, 500] } = typeof next === "function" ? next(request) : next;
      const text = typeof body === "string" ? body : JSON.stringify(body);
      const message = {
        id: "msg_1", type: "message", role: "assistant", model: request.model, stop_reason: stop, stop_sequence: null,
        content: text ? [{ type: "text", text, citations: null }] : [],
        usage: { input_tokens: tokens[0], output_tokens: tokens[1] },
      };
      const problem = { type: "error", error: { type: "api_error", message: "from the test" } };
      return new Response(JSON.stringify(status === 200 ? message : problem), { status, headers: { "content-type": "application/json" } });
    },
  });
  return { client, requests };
}

export const p = (text: string, quote = text, page = 1): PrintedValue => ({ text, quote, page });

export function line(changes: Partial<LineAnswer> = {}): LineAnswer {
  return { description: "Hex bolt M12", itemCode: "HB-M12", hsn: "7318", qty: "120", unit: "Boxes", unitPrice: "850.00", amount: "1,02,000.00", gstRate: "18%", quote: null, page: 1, ...changes };
}

/** What Claude should return for the PDF below. */
export function answer(changes: Partial<InvoiceAnswer> = {}): InvoiceAnswer {
  return {
    docType: "tax_invoice",
    invoiceNumber: p("DF/2612", "Invoice No. DF/2612"),
    invoiceDate: p("28-Dec-26", "Dated 28-Dec-26"),
    currency: p("Rs."),
    supplierName: p("Deccan Fasteners Pvt Ltd"),
    supplierGstin: p("36AAZCD0000F1ZX", "GSTIN 36AAZCD0000F1ZX"),
    buyerName: p("Aurora Labs Private Limited"),
    buyerGstin: p("36AAZCA0000L1ZN"),
    poNumber: p("PO-2001", "P.O. No. PO-2001"),
    challanNumbers: [],
    servicePeriod: null,
    bankAccount: p("50200011100011", "A/c No. 50200011100011"),
    ifsc: p("DEMO0000111"),
    pricesIncludeTax: false,
    gstRate: null,
    lines: [line()],
    taxable: p("1,02,000.00", "Taxable value 1,02,000.00"),
    cgst: p("9,180.00", "CGST 9% 9,180.00"),
    sgst: p("9,180.00", "SGST 9% 9,180.00"),
    igst: null,
    roundOff: null,
    total: p("1,20,360.00", "Total Rs. 1,20,360.00"),
    ...changes,
  };
}

export const INVOICE_WORDS = [
  "TAX INVOICE", "Deccan Fasteners Pvt Ltd", "GSTIN 36AAZCD0000F1ZX", "Phone 040-5550-0111",
  "Bill to: Aurora Labs Private Limited", "GSTIN 36AAZCA0000L1ZN",
  "Invoice No. DF/2612", "Dated 28-Dec-26", "P.O. No. PO-2001",
  "1  Hex bolt M12  7318  120 Boxes  850.00  1,02,000.00",
  "Taxable value 1,02,000.00", "CGST 9% 9,180.00", "SGST 9% 9,180.00", "Total Rs. 1,20,360.00",
  "Bank: Demo Bank Ltd", "A/c No. 50200011100011", "IFSC DEMO0000111",
];

/** A one-page PDF with real text. `hidden` lines are drawn in tiny white letters or not painted at all. */
export async function textPdf(lines = INVOICE_WORDS, { hidden = [], pages = 1 }: { hidden?: string[]; pages?: number } = {}): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage();
  lines.forEach((text, i) => page.drawText(text, { x: 40, y: 780 - i * 18, size: 11, font }));
  hidden.forEach((text, i) => {
    if (i > 0) page.pushOperators(setTextRenderingMode(TextRenderingMode.Invisible));
    page.drawText(text, { x: 40, y: 40 - i * 10, size: 1, font, color: rgb(1, 1, 1) });
  });
  for (let i = 1; i < pages; i++) pdf.addPage();
  return pdf.save();
}

/** A single grey pixel. */
export const PNG = new Uint8Array(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNoAAAAggCBd81ytgAAAABJRU5ErkJggg==", "base64"));

/** A PDF that is only a picture of a page, with an optional footer such as a scanning app adds. */
export async function scanPdf(footer?: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const picture = await pdf.embedPng(PNG);
  const page = pdf.addPage();
  page.drawImage(picture, { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() });
  if (footer) page.drawText(footer, { x: 40, y: 20, size: 8 });
  return pdf.save();
}

/** Under 3 KB, but drawing it takes hours: each drawing uses the one before it ten times, `levels` deep. */
export function endlessPdf(levels: number): Uint8Array {
  const drawing = (uses: string, content: string) =>
    `<</Type/XObject/Subtype/Form/BBox[0 0 600 800]/Resources<<${uses}>>/Length ${content.length}>>stream\n${content}\nendstream`;
  const drawings = Array.from({ length: levels }, (_, i) => drawing(`/XObject<</X ${i + 4} 0 R>>`, "/X Do ".repeat(10)));
  const last = levels + 4;
  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    `<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 800]/Resources<</XObject<</X ${last} 0 R>>>>/Contents ${last + 1} 0 R>>`,
    drawing("", "0 0 m 9 9 l S"), ...drawings, "<</Length 5>>stream\n/X Do\nendstream",
  ];
  const body = objects.map((object, i) => `${i + 1} 0 obj\n${object}\nendobj\n`).join("");
  return new TextEncoder().encode(`%PDF-1.7\n${body}trailer<</Size ${objects.length + 1}/Root 1 0 R>>\n%%EOF`);
}
