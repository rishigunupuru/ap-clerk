/** Purchase orders. The original value is never edited: agreed increases are separate rows, added on top. */
import type { Paise, PurchaseOrder } from "../types";
import type { Query } from "./client";

export async function listOrders(q: Query, ws: string): Promise<PurchaseOrder[]> {
  return q<PurchaseOrder>(
    `select o.number, o.vendor_code as "vendorCode", o.kind, o.title, o.status, o.created_on as "createdOn",
            o.value + coalesce((
              select sum(c.amount) from po_changes c
              where c.workspace_id = o.workspace_id and c.po_number = o.number
            ), 0) as value,
            (select json_agg(json_build_object(
                'lineNo', l.line_no, 'itemCode', l.item_code, 'description', l.description, 'hsn', l.hsn,
                'unit', l.unit, 'qty', l.qty, 'unitPrice', l.unit_price, 'gstRate', l.gst_rate
              ) order by l.line_no)
             from po_lines l where l.workspace_id = o.workspace_id and l.po_number = o.number) as lines
     from purchase_orders o
     where o.workspace_id = $1
     order by o.number`,
    [ws],
  );
}

export interface OrderIncrease {
  runId: string;
  poNumber: string;
  /** How much to add to the order's pre-tax value. */
  amount: Paise;
  /** Two different people. The table refuses the same person twice. */
  requestedBy: string;
  approvedBy: string;
  reason: string | null;
}

/** Call this once both people have agreed. It takes effect at once. */
export async function addOrderIncrease(q: Query, ws: string, increase: OrderIncrease): Promise<void> {
  await q(
    `insert into po_changes (workspace_id, po_number, run_id, amount, requested_by, approved_by, reason)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [ws, increase.poNumber, increase.runId, increase.amount, increase.requestedBy, increase.approvedBy, increase.reason],
  );
}
