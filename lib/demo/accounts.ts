/** The accounts the month-end draft suggests. A real company would use the names in its own ledger. */

/** Credited for what we received but haven't approved an invoice for. Services are not goods, so they have an account of their own. */
export const CREDIT = { goods: "Goods received, not invoiced", service: "Accrued expenses" };

const EQUIPMENT = "Furniture and equipment";
const PARTS = "Inventory, assembly parts";
const PACKING = "Inventory, packing material";

/** The account to debit, by item code. */
const DEBIT: Record<string, string> = {
  "HB-M12": PARTS, "HN-M12": PARTS, "WS-M12": PARTS, "AN-M16": "Repairs and maintenance expense",
  "BOX-3P": PACKING, "CTN-RT": PACKING, "CTN-PR": PACKING,
  "LT-14": EQUIPMENT, "DK-USBC": EQUIPMENT, "CHR-ERG": EQUIPMENT, "DSK-120": EQUIPMENT, "PED-3D": EQUIPMENT,
  "SVC-HK": "Housekeeping and cleaning expense",
};

export function debitAccountFor(itemCode: string): string {
  return DEBIT[itemCode] ?? "Account to be chosen by finance";
}
