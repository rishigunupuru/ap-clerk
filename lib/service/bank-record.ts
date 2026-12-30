/**
 * After two people changed a supplier's bank account: who did it, and which approved invoices still point to the
 * account before it. Those are never changed by us, so the person who releases the payment must be told.
 */
import { type Query, query } from "../db/client";
import { listVendors } from "../db/vendors";
import { PEOPLE } from "../demo/data";
import { dateText, ending } from "../rules/words";
import type { Vendor } from "../types";
import { indiaDate } from "./clock";

/** "changed on 31 Dec by Asha and Farhan". Null when this is the account our record started with. */
export async function howAccountChanged(ws: string, { code, bankAccount }: Vendor): Promise<string | null> {
  const [change] = await query<{ at: string; first: string; second: string }>(
    `select created_at as at, requested_by as first, approved_by as second from vendor_changes
     where workspace_id = $1 and vendor_code = $2 and new_bank_account = $3 order by id desc limit 1`, [ws, code, bankAccount]);
  if (!change) return null;
  const nameOf = (id: string) => PEOPLE.find((person) => person.id === id)!.name;
  const [day, month] = dateText(indiaDate(change.at)).split(" ");
  return `changed on ${day} ${month} by ${nameOf(change.first)} and ${nameOf(change.second)}`;
}

/** `then` is the supplier as it was when the invoice was approved. Null when the account is still the same. */
export async function accountChangedSince(ws: string, then: Vendor): Promise<string | null> {
  const now = accountOf(await listVendors(query, ws), then.code);
  if (now === then.bankAccount) return null;
  return `Our record changed to the account ${ending(now)} after this was approved. Check with the supplier before paying.`;
}

/** Numbers of the invoices that were approved for another account than the one on our record now, oldest first. */
export async function approvedForOldAccount(q: Query, ws: string, vendorCode: string): Promise<string[]> {
  const approved = await q<{ invoiceNumber: string; vendors: Vendor[] }>(
    `select invoice_number as "invoiceNumber", facts->'vendors' as vendors from runs
     where workspace_id = $1 and vendor_code = $2 and outcome = 'approved' and not archived and not is_history order by seq`, [ws, vendorCode]);
  const now = accountOf(await listVendors(q, ws), vendorCode);
  return approved.filter(({ vendors }) => accountOf(vendors, vendorCode) !== now).map(({ invoiceNumber }) => invoiceNumber);
}

function accountOf(vendors: Vendor[], code: string): string {
  return vendors.find((vendor) => vendor.code === code)!.bankAccount;
}
