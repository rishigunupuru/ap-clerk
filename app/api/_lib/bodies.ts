/** The shape of everything the screens may send. Anything else is refused before it reaches the app. */
import { z } from "zod";
import type { Action } from "@/lib/types";
import { INVOICE_TABS, type DeliveryInput } from "@/lib/views";

const short = z.string().max(100);
const reason = z.string().max(300).optional();
const paise = z.number().int().positive().max(1e13);
const lineNo = z.number().int().positive();

export const actionShape: z.ZodType<Action> = z.discriminatedUnion("type", [
  z.object({ type: z.literal("confirm_po"), poNumber: short }),
  z.object({ type: z.literal("match_line"), invoiceLineNo: lineNo, poLineNo: lineNo }),
  z.object({
    type: z.literal("correct_field"),
    field: z.enum(["invoiceNumber", "invoiceDate", "supplierGstin", "poNumber", "bankAccount", "taxable", "total", "cgst", "sgst", "igst", "buyerName", "buyerGstin", "currency"]),
    value: short, reason,
  }),
  z.object({ type: z.literal("accept_price"), reason }),
  z.object({ type: z.literal("raise_po"), amount: paise, reason }),
  z.object({ type: z.literal("not_duplicate"), reason }),
  z.object({ type: z.literal("replace_earlier"), runId: short }),
  z.object({ type: z.literal("bank_misprint"), reason }),
  z.object({ type: z.literal("bank_genuine"), reason }),
  z.object({ type: z.literal("confirm_service"), month: z.string().regex(/^\d{4}-\d{2}$/), amount: paise }),
  z.object({ type: z.literal("finance_signoff"), reason }),
  z.object({ type: z.literal("accept_age"), reason }),
  z.object({ type: z.literal("assign_delivery"), grn: short }),
  z.object({ type: z.literal("credit_note"), number: short, lineNo, qty: z.number().positive() }),
  z.object({ type: z.literal("reject"), why: z.enum(["duplicate", "fraud", "no_po", "wrong_invoice", "other"]), reason }),
]);

export const answerBody = z.object({ action: actionShape, attempt: z.number().int().nonnegative().optional() });

const count = z.number().min(-1e9).max(1e9);
export const deliveryBody: z.ZodType<DeliveryInput> = z.object({
  poNumber: short,
  challanNo: z.string().max(40).nullable(),
  receivedOn: z.string().max(10),
  lines: z.array(z.object({ lineNo, unit: z.string().max(20), challanQty: count.nullable(), acceptedQty: count, rejectedQty: count })).max(50),
});
export const saveDeliveryBody = z.intersection(deliveryBody, z.object({ token: z.string().max(100) }));

/** An example, or an invoice from "Try to fool it". A visitor's own file is sent as a form instead. */
export const startBody = z.union([
  z.object({ example: short, again: z.boolean().optional() }),
  z.object({
    fool: z.object({
      unitPrice: paise.max(1e9).optional(),
      bankAccount: z.string().regex(/^\d{9,18}$/).optional(),
      hiddenText: z.string().max(300).optional(),
    }),
  }),
]);

export const policyTextBody = z.object({ text: z.string().trim().min(1).max(6000) });
export const policyIdBody = z.object({ id: short });

/** The part after "?" in the address of the invoice list. */
export const invoiceFilter = z.object({ search: z.string().max(100).default(""), tab: z.enum(INVOICE_TABS).default("all") });
