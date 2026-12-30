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
import { CREDIT, debitAccountFor } from "../../demo/accounts";
import { formatRupees } from "../../money";
import { countOf, dateText, list, monthName } from "../../rules/words";
import { cleanNumber } from "../../text";
import type { Decision, OtherInvoice } from "../../types";
import type { MonthEndView } from "../../views";
import { todayInIndia } from "../clock";
import { OUTCOME_WORDS } from "../stages";
import { fittingOrders } from "./compare-order";
import { approvedOn, billedBy, countReceived } from "./figures";

const NOT_INCLUDED = [
  "GST. All amounts are before tax.",
  "Goods ordered but not received yet, and work that no buyer has confirmed.",
  "Anything received after the last day of the month, or already approved for payment.",
  "Closed orders.",
  "Price rises. Every line uses the price on the order.",
  "A check of what your ledger already holds.",
  "A decision whether furniture and equipment is an asset or an expense. Finance decides that.",
];

/** December is closed in the first days of January, so until then the draft is for the month just ended. */
const DAYS_TO_CLOSE = 10;

export async function monthEndView(ws: string): Promise<MonthEndView> {
  const asOf = todayInIndia();
  const [year, thisMonth, day] = asOf.split("-").map(Number);
  const month = day <= DAYS_TO_CLOSE ? thisMonth - 1 : thisMonth;
  const lastDay = isoDate(year, month, 0);
  const period = lastDay.slice(0, 7);

  const [orders, vendors, receipts, confirmations, invoices, decisions] = await Promise.all([
    listOrders(query, ws), listVendors(query, ws), listReceipts(query, ws), listServiceConfirmations(query, ws),
    listInvoices(query, ws), notApproved(ws),
  ]);

  const rows = orders.filter((order) => order.status === "open").flatMap((order): MonthEndView["rows"] => {
    const vendorName = vendors.find((vendor) => vendor.code === order.vendorCode)!.name;
    const approved = approvedOn(order, invoices);
    const waiting = decisions.filter((one) => isFor(one.decision, order.number) && !wasReplaced(one, approved));
    const base = { poNumber: order.number, vendorName, creditAccount: CREDIT[order.kind] };

    if (order.kind === "service") {
      const confirmed = Map.groupBy(confirmations.filter((one) => one.poNumber === order.number && one.month <= period), (one) => one.month);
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
    const received = receipts.filter((receipt) => receipt.poNumber === order.number && receipt.receivedOn <= lastDay);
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
  return {
    asOf, status: "draft", period, postingDate: lastDay, reversesOn: isoDate(year, month, 1),
    total: totalOf(rows), rows,
    debits: perAccount(rows, (row) => row.debitAccount), credits: perAccount(rows, (row) => row.creditAccount),
    notIncluded: NOT_INCLUDED,
  };
}

/** The rows added up per account, largest first. */
function perAccount(rows: MonthEndView["rows"], accountOf: (row: MonthEndView["rows"][number]) => string): MonthEndView["debits"] {
  return [...Map.groupBy(rows, accountOf)].map(([account, ofAccount]) => ({ account, amount: totalOf(ofAccount) })).sort((a, b) => b.amount - a.amount);
}

/** JavaScript counts months from 0, so 12 means next January. Day 0 is the day before the 1st: the last day of December. */
function isoDate(year: number, month: number, day: number): string {
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
}

const totalOf = (rows: { amount: number }[]) => rows.reduce((sum, row) => sum + row.amount, 0);

interface NotApproved { runId: string; invoiceNumber: string | null; decision: Decision }

/** Oldest first. */
async function notApproved(ws: string): Promise<NotApproved[]> {
  return query<NotApproved>(
    `select id as "runId", invoice_number as "invoiceNumber", decision from runs
     where workspace_id = $1 and not archived and outcome in ('held', 'needs_review', 'blocked', 'rejected') order by seq`,
    [ws],
  );
}

/** On this order, or without a PO number and it fits this one. */
function isFor({ poNumber, checks }: Decision, order: string): boolean {
  return poNumber === order || fittingOrders(checks.find((check) => check.rule === "R7s")!.expected).includes(order);
}

/** Rejected, and nobody waits for a corrected one: it was only a copy, or the corrected one is already approved. */
function wasReplaced({ invoiceNumber, decision: { outcome, failed } }: NotApproved, approved: OtherInvoice[]): boolean {
  return outcome === "rejected" && (failed[0] === "R6" || failed[0] === "R6s"
    || approved.some((other) => cleanNumber(other.invoiceNumber) === cleanNumber(invoiceNumber)));
}

function serviceMonth(invoice: OtherInvoice): string | undefined {
  return invoice.serviceMonth ?? invoice.invoiceDate?.slice(0, 7);
}

function whyWaiting(waiting: NotApproved[]): Pick<MonthEndView["rows"][number], "why" | "runId" | "hasOpenInvoice"> {
  const [oldest, ...others] = waiting.filter((one) => one.decision.outcome !== "rejected");
  if (!oldest) {
    const rejected = waiting.at(-1);
    if (!rejected) return { why: "No invoice has arrived yet.", runId: null, hasOpenInvoice: false };
    return { why: `${nameOf(rejected)} was rejected. Waiting for a corrected invoice.`, runId: rejected.runId, hasOpenInvoice: false };
  }
  const more = others.length === 0 ? "" : ` ${others.length} more open ${others.length === 1 ? "invoice is" : "invoices are"} on this order.`;
  return { why: `${nameOf(oldest)}: ${OUTCOME_WORDS[oldest.decision.outcome].toLowerCase()}. ${oldest.decision.sentence}${more}`, runId: oldest.runId, hasOpenInvoice: true };
}

const nameOf = ({ invoiceNumber }: NotApproved) => invoiceNumber ?? "An invoice without a number";
