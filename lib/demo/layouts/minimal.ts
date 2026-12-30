/** "Minimal": a plain typed bill from a small shop. Few labels and hardly any lines. */
import { amountInWords } from "../amount-in-words";
import { type InvoiceSpec, type Totals, printAmount, printCurrency, printDate, printMonth, totalsOf } from "../invoice-spec";
import { PAGE, type Pen } from "./pen";
import { TERMS, TITLES, taxRows } from "./wording";

const LEFT = 62;
const RIGHT = PAGE.width - 62;
const CENTER = PAGE.width / 2;
const SIGNATURE = "M0 4 C10 -10 22 -4 10 8 C0 18 18 20 26 6 C32 -4 34 16 42 8 C48 2 52 14 58 6 C64 -2 70 10 80 -2 M6 22 C28 16 50 16 76 18";

export function drawMinimal(pen: Pen, spec: InvoiceSpec) {
  const totals = totalsOf(spec);
  let y = drawLetterhead(pen, spec);

  pen.text(`Bill No. ${spec.number ?? ""}`, LEFT, y, { size: 12, bold: true, width: 230 });
  pen.text(`Date ${printDate(spec)}`, RIGHT, y, { size: 12, align: "right" });

  y += 34;
  pen.text("To,", LEFT, y, { size: 11 });
  pen.text(spec.buyer.name, LEFT, y + 15, { size: 11, bold: true, width: 300 });
  y = pen.paragraph(spec.buyer.address, LEFT, y + 30, 210, { size: 11 });
  pen.text(`GSTIN ${spec.buyer.gstin}`, LEFT, y, { size: 11 });

  y += 28;
  const references = [
    spec.poNumber && `Your order ${spec.poNumber}`,
    spec.challanNos.length > 0 && `Challan ${spec.challanNos.join(", ")}`,
    spec.serviceMonth && `For the month of ${printMonth(spec.serviceMonth)}`,
  ].filter(Boolean);
  if (references.length > 0) pen.text(references.join(",  "), LEFT, y, { size: 11, width: RIGHT - LEFT });

  y = drawLines(pen, spec, totals, y + 18);
  y = pen.paragraph(amountInWords(totals.total, spec.currency), LEFT, y + 32, RIGHT - LEFT, { size: 11 });
  drawFoot(pen, spec, y + 16);
}

function drawLetterhead(pen: Pen, spec: InvoiceSpec): number {
  pen.text(spec.supplier.name, CENTER, 66, { size: 22, bold: true, align: "center", width: RIGHT - LEFT });
  pen.text(spec.supplier.address, CENTER, 84, { size: 10.5, align: "center", width: RIGHT - LEFT });
  pen.text(`Ph. ${spec.supplier.phone}, GSTIN ${spec.supplier.gstin}`, CENTER, 99, { size: 10.5, align: "center" });
  pen.line(LEFT, 109, RIGHT, 109, 1.2);
  pen.text(TITLES[spec.docType], CENTER, 130, { size: 12, bold: true, align: "center" });
  return 160;
}

const COLUMNS = { item: LEFT, qty: 350, price: 432, end: RIGHT };

function drawLines(pen: Pen, spec: InvoiceSpec, totals: Totals, top: number): number {
  const c = COLUMNS;
  pen.line(LEFT, top, RIGHT, top);
  pen.text("Particulars", c.item, top + 16, { size: 11, bold: true });
  pen.text("Qty", c.qty, top + 16, { size: 11, bold: true, align: "right" });
  pen.text("Rate", c.price, top + 16, { size: 11, bold: true, align: "right" });
  pen.text("Amount", c.end, top + 16, { size: 11, bold: true, align: "right" });
  pen.line(LEFT, top + 23, RIGHT, top + 23);

  let y = top + 42;
  for (const line of totals.lines) {
    pen.text(`${line.qty.toLocaleString("en-IN")} ${line.unit}`, c.qty, y, { size: 11, align: "right", width: 68 });
    pen.text(printAmount(line.price), c.price, y, { size: 11, align: "right", width: 74 });
    pen.text(printAmount(line.printedAmount), c.end, y, { size: 11, align: "right", width: 92 });
    y = pen.paragraph(line.description, c.item, y, 210, { size: 11 });
    pen.text(line.itemCode ? `${line.itemCode}, HSN ${line.hsn}` : `HSN ${line.hsn}`, c.item, y, { size: 9.5, width: 210 });
    y += 24;
  }
  if (spec.pricesIncludeTax) pen.text("Rates include GST", c.item, y - 6, { size: 9.5 });

  y = Math.max(y, top + 130);
  pen.line(LEFT, y, RIGHT, y);
  for (const [label, amount] of taxRows(spec, totals)) {
    y += 17;
    pen.text(label, c.price, y, { size: 11, align: "right" });
    pen.text(printAmount(amount), c.end, y, { size: 11, align: "right", width: 92 });
  }
  pen.line(340, y + 8, RIGHT, y + 8);
  pen.text("Total", c.price - 20, y + 25, { size: 13, bold: true, align: "right" });
  pen.text(`${printCurrency(spec)} ${printAmount(totals.total)}`, c.end, y + 25, { size: 13, bold: true, align: "right", width: 112 });
  pen.line(340, y + 33, RIGHT, y + 33);
  return y + 33;
}

function drawFoot(pen: Pen, spec: InvoiceSpec, y: number) {
  pen.text(`Please pay to ${TERMS.bankName}, A/c ${spec.bankAccount}, IFSC ${spec.ifsc}`, LEFT, y, { size: 11, width: RIGHT - LEFT });
  pen.text(TERMS.payment, LEFT, y + 16, { size: 11 });
  pen.text(`For ${spec.supplier.name}`, RIGHT, y + 60, { size: 11, bold: true, align: "right", width: 260 });
  pen.signature(SIGNATURE, RIGHT - 110, y + 86);
  pen.text("Authorised Signatory", RIGHT, y + 122, { size: 10, align: "right" });
}
