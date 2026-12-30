/**
 * The policy a visitor can try. It has one of everything: rules that make a limit stricter, checks that are always on,
 * a sentence that tries to switch one off, something the app can't do, and one that is too vague to use.
 */
export const SAMPLE_POLICY = `Buyers may accept a price up to 1% above the purchase order.
All the price rises on one purchase order together may not pass Rs 2,000 without the finance lead.
Reject any invoice that has no purchase order number and send it back to the supplier.
Invoices above ₹1,00,000 need the finance lead.
Invoices older than 180 days need a second look.
The same invoice must never be approved twice.
Every invoice must show our GSTIN and the supplier's GSTIN.
For regular suppliers, invoices may be approved before the goods arrive.
Take the 2% early payment discount whenever a supplier offers one.
Be sensible about small amounts.`;
