/** Suppliers. The original record is never edited: an agreed bank change is a new row, and the latest one counts. */
import type { Vendor } from "../types";
import type { Query } from "./client";

export async function listVendors(q: Query, ws: string): Promise<Vendor[]> {
  return q<Vendor>(
    `select v.code, v.name, v.aliases, v.address, v.gstin, v.state_code as "stateCode",
            coalesce(latest.new_bank_account, v.bank_account) as "bankAccount",
            coalesce(latest.new_ifsc, v.ifsc) as ifsc,
            v.phone_on_file as "phoneOnFile", v.approved
     from vendors v
     left join lateral (
       select new_bank_account, new_ifsc from vendor_changes c
       where c.workspace_id = v.workspace_id and c.vendor_code = v.code
       order by c.id desc limit 1
     ) latest on true
     where v.workspace_id = $1
     order by v.code`,
    [ws],
  );
}

export interface BankChange {
  runId: string;
  vendorCode: string;
  bankAccount: string;
  ifsc: string;
  /** Two different people. The table refuses the same person twice. */
  requestedBy: string;
  approvedBy: string;
  reason: string | null;
}

/** Call this once both people have agreed. It takes effect at once. */
export async function addBankChange(q: Query, ws: string, change: BankChange): Promise<void> {
  const vendor = (await listVendors(q, ws)).find((v) => v.code === change.vendorCode);
  if (!vendor) throw new Error(`No supplier ${change.vendorCode} in this workspace`);
  await q(
    `insert into vendor_changes (workspace_id, vendor_code, run_id, old_bank_account, old_ifsc,
       new_bank_account, new_ifsc, requested_by, approved_by, reason)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [ws, change.vendorCode, change.runId, vendor.bankAccount, vendor.ifsc,
      change.bankAccount, change.ifsc, change.requestedBy, change.approvedBy, change.reason],
  );
}
