/** "Ledger": a boxed, black-and-white invoice, like the ones Indian accounting software prints. */
import { amountInWords } from "../amount-in-words";
import { type InvoiceSpec, type Totals, percentOf, printAmount, printCurrency, printDate, printMonth, totalsOf } from "../invoice-spec";
import { PAGE, type Pen } from "./pen";
import { STATE_NAMES, TERMS, TITLES, stateLine, taxRows } from "./wording";

const LEFT = 36;
const RIGHT = PAGE.width - 36;
const MIDDLE = 300;
const TOP = 52;
const SIGNATURE = "M0 14 C6 -8 14 -10 11 8 C9 20 3 18 12 6 C18 -2 20 14 26 5 C30 -1 31 12 37 4 C43 -4 42 12 50 5 C56 0 60 8 74 1";

export function drawLedger(pen: Pen, spec: InvoiceSpec) {
  const totals = totalsOf(spec);
  pen.text(TITLES[spec.docType], PAGE.width / 2, 40, { size: 12, bold: true, align: "center" });
  pen.text("(ORIGINAL FOR RECIPIENT)", RIGHT, 40, { size: 7.5, align: "right" });

  drawParties(pen, spec);
  drawDetails(pen, spec);
  let y = drawLines(pen, spec, totals, TOP + 186);
  pen.text("E. & O.E", RIGHT - 6, y + 11, { size: 7.5, align: "right" });
  y = drawWords(pen, "Amount chargeable (in words)", amountInWords(totals.total, spec.currency), y);
  y = drawTaxTable(pen, spec, totals, y);
  y = drawWords(pen, "Tax amount (in words)", amountInWords(totals.tax, spec.currency), y);
  y = drawBankAndSignature(pen, spec, y);

  pen.box(LEFT, TOP, RIGHT - LEFT, y - TOP);
  const city = STATE_NAMES[spec.supplier.gstin.slice(0, 2)].capital.toUpperCase();
  pen.text(`SUBJECT TO ${city} JURISDICTION`, PAGE.width / 2, y + 14, { size: 7.5, align: "center" });
  pen.text("This is a computer generated invoice", PAGE.width / 2, y + 25, { size: 7.5, align: "center" });
}

/** Supplier on top, buyer below, both on the left. */
function drawParties(pen: Pen, spec: InvoiceSpec) {
  const width = MIDDLE - LEFT - 12;
  let y = TOP + 14;
  pen.text(spec.supplier.name, LEFT + 6, y, { size: 11, bold: true, width });
  y = pen.paragraph(spec.supplier.address, LEFT + 6, y + 13, width);
  pen.text(`GSTIN/UIN: ${spec.supplier.gstin}`, LEFT + 6, y, { width });
  pen.text(`State Name: ${stateLine(spec.supplier.gstin)}`, LEFT + 6, y + 12, { width });
  pen.text(`Contact: ${spec.supplier.phone}`, LEFT + 6, y + 24, { width });

  pen.line(LEFT, TOP + 93, MIDDLE, TOP + 93);
  y = TOP + 104;
  pen.text("Buyer (Bill to)", LEFT + 6, y, { size: 7.5 });
  pen.text(spec.buyer.name, LEFT + 6, y + 13, { size: 10, bold: true, width });
  y = pen.paragraph(spec.buyer.address, LEFT + 6, y + 26, width);
  pen.text(`GSTIN/UIN: ${spec.buyer.gstin}`, LEFT + 6, y, { width });
  pen.text(`State Name: ${stateLine(spec.buyer.gstin)}`, LEFT + 6, y + 12, { width });
}

/** The grid of small boxes on the right. A box with nothing to say stays empty, as accounting software does. */
function drawDetails(pen: Pen, spec: InvoiceSpec) {
  const numberLabel = spec.docType === "credit_note" ? "Credit Note No." : "Invoice No.";
  const boxes: [label: string, value: string | null][] = [
    [numberLabel, spec.number], ["Dated", printDate(spec)],
    ["Buyer's Order No.", spec.poNumber], ["Terms of Payment", "30 Days"],
    ["Delivery Note", spec.challanNos.join(", ")], ["Service Period", spec.serviceMonth && printMonth(spec.serviceMonth)],
    ["Dispatched through", spec.serviceMonth ? null : "By Road"], ["Destination", STATE_NAMES[spec.buyer.gstin.slice(0, 2)].capital],
    ["Place of Supply", stateLine(spec.buyer.gstin)], ["Other References", null],
  ];
  const width = (RIGHT - MIDDLE) / 2;
  const height = 186 / (boxes.length / 2);
  boxes.forEach(([label, value], i) => {
    const x = MIDDLE + (i % 2) * width;
    const y = TOP + Math.floor(i / 2) * height;
    pen.box(x, y, width, height);
    pen.text(label, x + 5, y + 11, { size: 7.5 });
    if (value) pen.text(value, x + 5, y + 26, { bold: true, width: width - 10 });
  });
}

const COLUMNS = { no: LEFT, item: 58, hsn: 246, rate: 290, qty: 326, price: 388, per: 448, amount: 474, end: RIGHT };

function drawLines(pen: Pen, spec: InvoiceSpec, totals: Totals, top: number): number {
  const c = COLUMNS;
  const head = { size: 8, align: "center" as const };
  pen.text("Sl", (c.no + c.item) / 2, top + 13, head);
  pen.text(spec.serviceMonth ? "Particulars of Service" : "Description of Goods", (c.item + c.hsn) / 2, top + 13, head);
  pen.text("HSN/SAC", (c.hsn + c.rate) / 2, top + 13, head);
  pen.text("GST", (c.rate + c.qty) / 2, top + 13, head);
  pen.text("Quantity", (c.qty + c.price) / 2, top + 13, head);
  pen.text(spec.pricesIncludeTax ? "Rate (incl. GST)" : "Rate", (c.price + c.per) / 2, top + 13, { ...head, width: c.per - c.price - 6 });
  pen.text("per", (c.per + c.amount) / 2, top + 13, head);
  pen.text("Amount", (c.amount + c.end) / 2, top + 13, head);
  pen.line(LEFT, top, RIGHT, top);
  pen.line(LEFT, top + 19, RIGHT, top + 19);

  let y = top + 34;
  totals.lines.forEach((line, i) => {
    pen.text(String(i + 1), (c.no + c.item) / 2, y, { align: "center" });
    pen.text(line.hsn, (c.hsn + c.rate) / 2, y, { align: "center" });
    pen.text(`${spec.gstRate}%`, (c.rate + c.qty) / 2, y, { align: "center" });
    pen.text(`${line.qty.toLocaleString("en-IN")} ${line.unit}`, c.price - 5, y, { bold: true, align: "right", width: c.price - c.qty - 8 });
    pen.text(printAmount(line.price), c.per - 5, y, { align: "right", width: c.per - c.price - 8 });
    pen.text(line.unit, (c.per + c.amount) / 2, y, { align: "center", width: c.amount - c.per - 4 });
    pen.text(printAmount(line.printedAmount), c.end - 5, y, { bold: true, align: "right", width: c.end - c.amount - 8 });
    y = pen.paragraph(line.description, c.item + 5, y, c.hsn - c.item - 10, { bold: true });
    if (line.itemCode) y = pen.paragraph(`Item code: ${line.itemCode}`, c.item + 5, y, c.hsn - c.item - 10, { size: 8 });
    y += 6;
  });

  // Tax is shown inside the table, under the goods.
  pen.line(c.amount, y - 8, c.end, y - 8);
  y += 6;
  for (const [label, amount] of taxRows(spec, totals)) {
    pen.text(label, c.hsn - 6, y, { align: "right" });
    pen.text(printAmount(amount), c.end - 5, y, { bold: true, align: "right", width: c.end - c.amount - 8 });
    y += 15;
  }

  const bottom = Math.max(y + 6, top + 250);
  for (const x of [c.item, c.hsn, c.rate, c.qty, c.price, c.per, c.amount]) pen.line(x, top, x, bottom + 20);
  pen.line(LEFT, bottom, RIGHT, bottom);
  pen.text("Total", c.hsn - 6, bottom + 14, { align: "right" });
  if (new Set(spec.lines.map((line) => line.unit)).size === 1) {
    const quantity = spec.lines.reduce((sum, line) => sum + line.qty, 0);
    pen.text(`${quantity.toLocaleString("en-IN")} ${spec.lines[0].unit}`, c.price - 5, bottom + 14, { bold: true, align: "right", width: c.price - c.qty - 8 });
  }
  pen.text(`${printCurrency(spec)} ${printAmount(totals.total)}`, c.end - 5, bottom + 14, { size: 10, bold: true, align: "right", width: c.end - c.amount - 8 });
  pen.line(LEFT, bottom + 20, RIGHT, bottom + 20);
  return bottom + 20;
}

function drawWords(pen: Pen, label: string, words: string, top: number): number {
  pen.text(label, LEFT + 6, top + 11, { size: 7.5 });
  const y = pen.paragraph(words, LEFT + 6, top + 24, RIGHT - LEFT - 12, { bold: true });
  pen.line(LEFT, y - 4, RIGHT, y - 4);
  return y - 4;
}

/** One row per tax code (HSN), with the tax split into its parts. */
function drawTaxTable(pen: Pen, spec: InvoiceSpec, totals: Totals, top: number): number {
  const parts = spec.taxType === "igst"
    ? [{ name: "IGST", rate: spec.gstRate, total: totals.igst }]
    : [{ name: "CGST", rate: spec.gstRate / 2, total: totals.cgst }, { name: "SGST", rate: spec.gstRate / 2, total: totals.sgst }];
  const taxableEdge = 240;
  const partWidth = (460 - taxableEdge) / parts.length;
  const partEdge = (i: number) => taxableEdge + (i + 1) * partWidth;

  const row = (y: number, first: string, taxable: string, amounts: string[], last: string, bold: boolean) => {
    pen.text(first, LEFT + 6, y, { size: 8, bold });
    pen.text(taxable, taxableEdge - 5, y, { size: 8, bold, align: "right" });
    amounts.forEach((amount, i) => pen.text(amount, partEdge(i) - 5, y, { size: 8, bold, align: "right", width: partWidth - 8 }));
    pen.text(last, RIGHT - 5, y, { size: 8, bold, align: "right" });
  };

  let y = top + 11;
  row(y, "HSN/SAC", "Taxable Value", parts.map((p) => `${p.name} @ ${p.rate}%`), "Total Tax", false);
  pen.line(LEFT, y + 4, RIGHT, y + 4);
  for (const hsn of new Set(spec.lines.map((line) => line.hsn))) {
    y += 14;
    const taxable = totals.lines.filter((line) => line.hsn === hsn).reduce((sum, line) => sum + line.amount, 0);
    const amounts = parts.map((p) => percentOf(taxable, p.rate));
    row(y, hsn, printAmount(taxable), amounts.map(printAmount), printAmount(amounts.reduce((a, b) => a + b, 0)), false);
  }
  pen.line(LEFT, y + 4, RIGHT, y + 4);
  y += 14;
  row(y, "Total", printAmount(totals.taxable), parts.map((p) => printAmount(p.total)), printAmount(totals.tax), true);
  for (const x of [150, taxableEdge, ...parts.map((_, i) => partEdge(i))]) pen.line(x, top, x, y + 5);
  pen.line(LEFT, y + 5, RIGHT, y + 5);
  return y + 5;
}

function drawBankAndSignature(pen: Pen, spec: InvoiceSpec, top: number): number {
  pen.text("Declaration", LEFT + 6, top + 12, { size: 8, bold: true });
  pen.paragraph(`${TERMS.declaration} ${TERMS.payment}`, LEFT + 6, top + 24, MIDDLE - LEFT - 20, { size: 8 });

  pen.text("Company's Bank Details", MIDDLE + 6, top + 12, { size: 8, bold: true });
  const bank = [["A/c Holder", spec.supplier.name], ["Bank Name", TERMS.bankName], ["A/c No.", spec.bankAccount], ["IFS Code", spec.ifsc]];
  bank.forEach(([label, value], i) => {
    pen.text(label, MIDDLE + 6, top + 25 + i * 12, { size: 8.5 });
    pen.text(value, MIDDLE + 66, top + 25 + i * 12, { size: 8.5, bold: true, width: RIGHT - MIDDLE - 72 });
  });

  pen.line(MIDDLE, top, MIDDLE, top + 134);
  pen.line(MIDDLE, top + 70, RIGHT, top + 70);
  pen.text(`for ${spec.supplier.name}`, RIGHT - 6, top + 81, { size: 8.5, bold: true, align: "right", width: RIGHT - MIDDLE - 12 });
  pen.signature(SIGNATURE, RIGHT - 92, top + 102);
  pen.text("Authorised Signatory", RIGHT - 6, top + 128, { size: 8, align: "right" });
  return top + 134;
}
