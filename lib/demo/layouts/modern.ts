/** "Modern": a clean invoice with a coloured header, like the ones online billing apps make. */
import { rgb } from "pdf-lib";
import { amountInWords } from "../amount-in-words";
import { type InvoiceSpec, type Totals, printAmount, printCurrency, printDate, printMonth, totalsOf } from "../invoice-spec";
import { PAGE, type Pen } from "./pen";
import { TERMS, TITLES, stateLine, taxRows } from "./wording";

const LEFT = 44;
const RIGHT = PAGE.width - 44;
const SIGNATURE = "M2 18 C14 -14 26 -12 14 10 C8 22 0 16 16 8 C30 0 26 16 36 8 C42 2 40 18 48 6 C52 -6 58 -8 52 12 C50 20 62 8 78 6";
const TEAL = rgb(0.05, 0.36, 0.4);
const PALE = rgb(0.92, 0.95, 0.95);
const GREY = rgb(0.4, 0.44, 0.46);
const RULE = rgb(0.82, 0.86, 0.87);
const WHITE = rgb(1, 1, 1);

export function drawModern(pen: Pen, spec: InvoiceSpec) {
  const totals = totalsOf(spec);
  drawHeader(pen, spec);
  const y = drawBuyerAndDetails(pen, spec, 138);
  const afterLines = drawLines(pen, spec, totals, y + 14);
  drawTotals(pen, spec, totals, afterLines + 18);
  drawPayment(pen, spec, totals, afterLines + 18);
  drawFooter(pen, spec, Math.max(afterLines + 210, 590));
}

function drawHeader(pen: Pen, spec: InvoiceSpec) {
  pen.fill(0, 0, PAGE.width, 108, TEAL);
  pen.text(spec.supplier.name, LEFT, 42, { size: 19, bold: true, color: WHITE, width: 330 });
  const y = pen.paragraph(spec.supplier.address, LEFT, 60, 300, { color: WHITE });
  pen.text(`GSTIN ${spec.supplier.gstin}  |  Phone ${spec.supplier.phone}`, LEFT, y + 3, { color: WHITE, width: 330 });
  pen.text(TITLES[spec.docType], RIGHT, 42, { size: 15, bold: true, color: WHITE, align: "right", width: 160 });
  if (spec.number) pen.text(`No. ${spec.number}`, RIGHT, 60, { size: 10.5, color: WHITE, align: "right", width: 160 });
}

function drawBuyerAndDetails(pen: Pen, spec: InvoiceSpec, top: number): number {
  pen.text("BILLED TO", LEFT, top, { size: 7.5, bold: true, color: TEAL });
  pen.text(spec.buyer.name, LEFT, top + 16, { size: 11, bold: true, width: 240 });
  const y = pen.paragraph(spec.buyer.address, LEFT, top + 30, 180);
  pen.text(`GSTIN ${spec.buyer.gstin}`, LEFT, y + 2, { width: 230 });

  const details: [label: string, value: string | null][] = [
    ["Invoice date", printDate(spec)],
    ["PO number", spec.poNumber],
    ["Delivery challan", spec.challanNos.join(", ")],
    ["Service period", spec.serviceMonth && printMonth(spec.serviceMonth)],
    ["Payment terms", "30 days"],
    ["Place of supply", stateLine(spec.buyer.gstin)],
  ];
  details.filter(([, value]) => value).forEach(([label, value], i) => {
    pen.text(label, 335, top + i * 16, { color: GREY });
    pen.text(value!, RIGHT, top + i * 16, { bold: true, align: "right", width: 140 });
  });
  return top + 76;
}

const COLUMNS = { no: LEFT + 8, item: 70, hsn: 290, qty: 380, price: 450, end: RIGHT - 8 };

function drawLines(pen: Pen, spec: InvoiceSpec, totals: Totals, top: number): number {
  const c = COLUMNS;
  const head = { size: 8, bold: true, color: TEAL };
  pen.fill(LEFT, top, RIGHT - LEFT, 22, PALE);
  pen.text("#", c.no, top + 14, head);
  pen.text("Item", c.item, top + 14, head);
  pen.text("HSN/SAC", c.hsn, top + 14, { ...head, align: "center" });
  pen.text("Quantity", c.qty, top + 14, { ...head, align: "right" });
  pen.text(spec.pricesIncludeTax ? "Price incl. GST" : "Unit price", c.price, top + 14, { ...head, align: "right", width: 62 });
  pen.text(`Amount (${printCurrency(spec)})`, c.end, top + 14, { ...head, align: "right" });

  let y = top + 39;
  totals.lines.forEach((line, i) => {
    pen.text(String(i + 1), c.no, y);
    pen.text(line.hsn, c.hsn, y, { align: "center" });
    pen.text(`${line.qty.toLocaleString("en-IN")} ${line.unit}`, c.qty, y, { align: "right", width: 62 });
    pen.text(printAmount(line.price), c.price, y, { align: "right", width: 62 });
    pen.text(printAmount(line.printedAmount), c.end, y, { align: "right", width: 82 });
    y = pen.paragraph(line.description, c.item, y, 185, { bold: true });
    const small = line.itemCode ? `Code ${line.itemCode}, GST ${spec.gstRate}%` : `GST ${spec.gstRate}%`;
    pen.text(small, c.item, y, { size: 8, color: GREY });
    pen.line(LEFT, y + 9, RIGHT, y + 9, 0.6, RULE);
    y += 26;
  });
  return y - 17;
}

function drawTotals(pen: Pen, spec: InvoiceSpec, totals: Totals, top: number) {
  let y = top;
  for (const [label, amount] of taxRows(spec, totals)) {
    pen.text(label, 345, y, { color: GREY });
    pen.text(printAmount(amount), COLUMNS.end, y, { align: "right" });
    y += 18;
  }
  pen.fill(335, y - 8, RIGHT - 335, 28, TEAL);
  pen.text("Total", 345, y + 10, { size: 11, bold: true, color: WHITE });
  pen.text(`${printCurrency(spec)} ${printAmount(totals.total)}`, COLUMNS.end, y + 10, { size: 12, bold: true, color: WHITE, align: "right", width: 140 });
}

function drawPayment(pen: Pen, spec: InvoiceSpec, totals: Totals, top: number) {
  pen.text("AMOUNT IN WORDS", LEFT, top, { size: 7.5, bold: true, color: TEAL });
  let y = pen.paragraph(amountInWords(totals.total, spec.currency), LEFT, top + 14, 260);
  y += 12;
  pen.text("PAY TO", LEFT, y, { size: 7.5, bold: true, color: TEAL });
  const bank = [["Account name", spec.supplier.name], ["Bank", TERMS.bankName], ["Account no.", spec.bankAccount], ["IFSC", spec.ifsc]];
  bank.forEach(([label, value], i) => {
    pen.text(label, LEFT, y + 15 + i * 14, { color: GREY });
    pen.text(value, LEFT + 74, y + 15 + i * 14, { bold: true, width: 190 });
  });
}

function drawFooter(pen: Pen, spec: InvoiceSpec, top: number) {
  pen.text(`For ${spec.supplier.name}`, RIGHT, top, { bold: true, align: "right", width: 220 });
  pen.signature(SIGNATURE, RIGHT - 100, top + 26);
  pen.line(RIGHT - 130, top + 48, RIGHT, top + 48, 0.6, GREY);
  pen.text("Authorised signatory", RIGHT, top + 60, { size: 8, color: GREY, align: "right" });
  pen.line(LEFT, 772, RIGHT, 772, 0.6, RULE);
  pen.paragraph(`${TERMS.payment} ${TERMS.declaration}`, LEFT, 786, RIGHT - LEFT, { size: 7.5, color: GREY });
}
