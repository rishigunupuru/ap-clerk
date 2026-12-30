/**
 * A draft of the month-end accrual: what the company has received that isn't on an approved invoice yet.
 * Goods: accepted minus billed on approved invoices, at the order's price. Services: confirmed minus approved, by month.
 * Every row is one suggested journal line. Finance reviews it, and nothing is booked here.
 */
import { query } from "../../db/client";
import { listOrders } from "../../db/orders";
import { listReceipts, listServiceConfirmations } from "../../db/receipts";
import { listInvoices } from "../../db/runs";
import { listVendors } from "../../db/vendors";
import { debitAccountFor, RECEIVED_NOT_INVOICED } from "../../demo/accounts";
import { formatRupees } from "../../money";
import { countOf, dateText, list, monthName } from "../../rules/words";
import type { Decision, OtherInvoice } from "../../types";
import type { MonthEndView } from "../../views";
import { todayInIndia } from "../clock";
import { OUTCOME_WORDS } from "../stages";
import { approvedOn, billedBy, countReceived } from "./figures";
import { ordersToConfirm } from "./list-item";

const NOT_INCLUDED = [
  "GST. All amounts are before tax.",
  "Goods ordered but not received yet, and work that no buyer has confirmed.",
  "Anything already approved for payment.",
  "Closed orders.",
  "Price rises. Every line uses the price on the order.",
  "A decision whether furniture and equipment is an asset or an expense. Finance decides that.",
];

export async function monthEndView(ws: string): Promise<MonthEndView> {
  const [orders, vendors, receipts, confirmations, invoices, decisions] = await Promise.all([
    listOrders(query, ws), listVendors(query, ws), listReceipts(query, ws), listServiceConfirmations(query, ws),
    listInvoices(query, ws), openDecisions(ws),
  ]);

  const rows = orders.filter((order) => order.status === "open").flatMap((order): MonthEndView["rows"] => {
    const vendorName = vendors.find((vendor) => vendor.code === order.vendorCode)!.name;
    const approved = approvedOn(order, invoices);
    const waiting = decisions.filter((one) => isFor(one.decision, order.number));
    const base = { poNumber: order.number, vendorName };

    if (order.kind === "service") {
      const confirmed = Map.groupBy(confirmations.filter((one) => one.poNumber === order.number), (one) => one.month);
      return [...confirmed].flatMap(([month, parts]) => {
        const billed = approved.filter((one) => serviceMonth(one) === month).reduce((sum, one) => sum + one.taxable, 0);
        const amount = parts.reduce((sum, one) => sum + one.amount, 0) - billed;
        if (amount <= 0) return [];
        const sameMonth = waiting.filter((one) => one.decision.ledger.serviceMonth === month);
        return [{
          ...base, what: `${order.title}, ${monthName(month)}`, quantity: billed > 0 ? "Part of 1 month" : "1 month", amount, ...whyWaiting(sameMonth),
          debitAccount: debitAccountFor(order.lines[0].itemCode),
          calculation: billed > 0 ? `${formatRupees(amount + billed)} confirmed - ${formatRupees(billed)} approved` : `${formatRupees(amount)} confirmed`,
          evidence: `Confirmed by ${list([...new Set(parts.map((one) => one.confirmedBy))])}`,
        }];
      });
    }
    const received = receipts.filter((receipt) => receipt.poNumber === order.number);
    return order.lines.flatMap((line) => {
      const left = countReceived(received, line).accepted - billedBy(approved, line.lineNo);
      if (left <= 0) return [];
      const grns = received.filter((receipt) => receipt.lines.some((one) => one.lineNo === line.lineNo && one.acceptedQty > 0));
      return [{
        ...base, what: line.description, quantity: countOf(left, line), amount: Math.round(left * line.unitPrice), ...whyWaiting(waiting),
        debitAccount: debitAccountFor(line.itemCode),
        calculation: `${countOf(left, line)} x ${formatRupees(line.unitPrice)}`,
        evidence: list(grns.map((receipt) => `${receipt.grn}, ${dateText(receipt.receivedOn)}`)),
      }];
    });
  });
  const asOf = todayInIndia();
  const [year, month] = asOf.split("-").map(Number);
  const accounts = Map.groupBy(rows, (row) => row.debitAccount);
  return {
    asOf, status: "draft", period: asOf.slice(0, 7), postingDate: isoDate(year, month, 0), reversesOn: isoDate(year, month, 1),
    total: totalOf(rows), creditAccount: RECEIVED_NOT_INVOICED, rows,
    debits: [...accounts].map(([account, ofAccount]) => ({ account, amount: totalOf(ofAccount) })).sort((a, b) => b.amount - a.amount),
    notIncluded: NOT_INCLUDED,
  };
}

/** JavaScript counts months from 0, so 12 means next January. Day 0 is the day before the 1st: the last day of December. */
function isoDate(year: number, month: number, day: number): string {
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
}

const totalOf = (rows: { amount: number }[]) => rows.reduce((sum, row) => sum + row.amount, 0);

interface OpenDecision { runId: string; invoiceNumber: string | null; decision: Decision }

/** Oldest first. */
async function openDecisions(ws: string): Promise<OpenDecision[]> {
  return query<OpenDecision>(
    `select id as "runId", invoice_number as "invoiceNumber", decision from runs
     where workspace_id = $1 and not archived and outcome in ('held', 'needs_review', 'blocked') order by seq`,
    [ws],
  );
}

/** On this order, or waiting for someone to confirm that it is. */
function isFor({ poNumber, question }: Decision, order: string): boolean {
  return poNumber === order || ordersToConfirm(question).includes(order);
}

function serviceMonth(invoice: OtherInvoice): string | undefined {
  return invoice.serviceMonth ?? invoice.invoiceDate?.slice(0, 7);
}

function whyWaiting(waiting: OpenDecision[]): { why: string; runId: string | null } {
  const [oldest, ...others] = waiting;
  if (!oldest) return { why: "No invoice has arrived yet.", runId: null };
  const more = others.length === 0 ? "" : ` ${others.length} more open ${others.length === 1 ? "invoice is" : "invoices are"} on this order.`;
  const name = oldest.invoiceNumber ?? "An invoice without a number";
  return { why: `${name}: ${OUTCOME_WORDS[oldest.decision.outcome].toLowerCase()}. ${oldest.decision.sentence}${more}`, runId: oldest.runId };
}
