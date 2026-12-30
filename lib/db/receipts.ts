/** What arrived: goods receipts, and the months of service a buyer has confirmed. */
import { cleanNumber } from "../text";
import type { Receipt, ServiceConfirmation } from "../types";
import type { Query } from "./client";
import { insertRows } from "./insert-rows";

export async function listReceipts(q: Query, ws: string): Promise<Receipt[]> {
  return q<Receipt>(
    `select r.grn, r.po_number as "poNumber", r.challan_no as "challanNo",
            r.received_on as "receivedOn", r.recorded_by as "recordedBy",
            (select json_agg(json_build_object(
                'lineNo', l.line_no, 'unit', l.unit, 'challanQty', l.challan_qty,
                'acceptedQty', l.accepted_qty, 'rejectedQty', l.rejected_qty
              ) order by l.line_no)
             from receipt_lines l where l.workspace_id = r.workspace_id and l.grn = r.grn) as lines
     from receipts r
     where r.workspace_id = $1
     order by r.grn`,
    [ws],
  );
}

/** Hands out the next goods receipt number. Two people recording at once always get different numbers. */
export async function nextGrn(q: Query, ws: string): Promise<string> {
  const [row] = await q<{ number: number }>(
    "update workspaces set next_grn = next_grn + 1 where id = $1 returning next_grn - 1 as number",
    [ws],
  );
  if (!row) throw new Error("No such workspace");
  return `GRN-${row.number}`;
}

/** `alreadyRecorded` says which number was used before. Nothing is stored in that case. */
export type AddReceiptResult = { added: true } | { added: false; alreadyRecorded: "grn" | "challan" };

/** Call inside tx(), so a receipt is never stored without its lines. */
export async function addReceipt(q: Query, ws: string, receipt: Receipt): Promise<AddReceiptResult> {
  if (receipt.lines.length === 0) throw new Error("A receipt needs at least one line");
  const added = await q(
    `insert into receipts (workspace_id, grn, po_number, challan_no, clean_challan, received_on, recorded_by)
     values ($1, $2, $3, $4, $5, $6, $7) on conflict do nothing returning grn`,
    [ws, receipt.grn, receipt.poNumber, receipt.challanNo, cleanNumber(receipt.challanNo) || null,
      receipt.receivedOn, receipt.recordedBy],
  );
  if (added.length === 0) {
    const sameGrn = await q("select 1 from receipts where workspace_id = $1 and grn = $2", [ws, receipt.grn]);
    return { added: false, alreadyRecorded: sameGrn.length > 0 ? "grn" : "challan" };
  }
  await insertRows(
    q, "receipt_lines",
    ["workspace_id", "grn", "line_no", "unit", "challan_qty", "accepted_qty", "rejected_qty"],
    receipt.lines.map((l) => [ws, receipt.grn, l.lineNo, l.unit, l.challanQty, l.acceptedQty, l.rejectedQty]),
  );
  return { added: true };
}

export async function listServiceConfirmations(q: Query, ws: string): Promise<ServiceConfirmation[]> {
  return q<ServiceConfirmation>(
    `select po_number as "poNumber", month, amount, confirmed_by as "confirmedBy"
     from service_confirmations where workspace_id = $1 order by po_number, month`,
    [ws],
  );
}

/** False when that month was already confirmed for the order. The first confirmation stays. */
export async function addServiceConfirmation(q: Query, ws: string, confirmation: ServiceConfirmation): Promise<boolean> {
  const added = await q(
    `insert into service_confirmations (workspace_id, po_number, month, amount, confirmed_by)
     values ($1, $2, $3, $4, $5) on conflict do nothing returning month`,
    [ws, confirmation.poNumber, confirmation.month, confirmation.amount, confirmation.confirmedBy],
  );
  return added.length > 0;
}
