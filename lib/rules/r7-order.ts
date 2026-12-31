/** R7: is there an open order for this supplier? R7s: when no PO number is printed, ask a person which open order it is for. */
import { formatRupees } from "../money";
import { cleanNumber } from "../text";
import type { PurchaseOrder, Vendor } from "../types";
import { decisionsOf, type DecisionOf } from "./decisions";
import type { Invoice } from "./invoice";
import { everyLineFits, matchLines } from "./match-lines";
import { choice, fail, notRun, pass, rejectChoice, type RuleResult } from "./results";
import { list } from "./words";

export interface OrderSearch {
  printed: string | null;
  /** The person's decision that chose the order, when there is one. */
  confirmed: DecisionOf<"confirm_po"> | null;
  /** The supplier's order with that number, open or closed. */
  order: PurchaseOrder | null;
  /** Open orders that fit an invoice without a PO number. */
  candidates: PurchaseOrder[];
}

export function findOrder({ facts, reading }: Invoice, vendor: Vendor): OrderSearch {
  const printed = reading.poNumber.value || null;
  const orders = facts.purchaseOrders.filter((order) => order.vendorCode === vendor.code);
  const confirmed = decisionsOf(facts.decisions, "confirm_po").at(-1) ?? null;

  // Under a "no PO, no pay" policy nobody can fill in a missing number, so an earlier confirmation doesn't count.
  if (!printed && facts.settings.missingPo === "reject") return { printed, confirmed: null, order: null, candidates: [] };

  const wanted = confirmed?.action.poNumber ?? printed;
  if (wanted) return { printed, confirmed, order: orders.find((order) => poKey(order.number) === poKey(wanted)) ?? null, candidates: [] };

  const candidates = orders.filter((order) => order.status === "open" && everyLineFits(matchLines(reading, order)));
  return { printed, confirmed, order: null, candidates };
}

/** "PO-2001", "PO 2001" and "2001" are the same order. */
function poKey(number: string): string {
  return cleanNumber(number).replace(/^PO/, "");
}

export function checkOrder({ facts, reading }: Invoice, vendor: Vendor, search: OrderSearch): RuleResult[] {
  const { printed, confirmed, order, candidates } = search;
  const atRisk = reading.total.value ?? undefined;
  const askSupplier = "Reject, ask the supplier for the PO number";

  if (!printed && !confirmed) {
    if (facts.settings.missingPo === "reject") {
      const sentence = "No order number (PO) is printed, and the policy says to reject these. The supplier can send it again with the PO number.";
      return [
        notRun("R7", "Not checked: no PO number is printed."),
        fail("R7s", sentence, { role: "ap_reviewer", text: sentence, choices: [rejectChoice(askSupplier, "no_po")] }, { expected: "A PO number", found: "None printed", atRisk }),
      ];
    }
    if (candidates.length === 1) {
      const [{ number, title, value }] = candidates;
      const billed = formatRupees(reading.taxable.value ?? 0);
      return [
        notRun("R7", "Not checked: waiting for a person to confirm the order."),
        fail("R7s", `No order number (PO) is printed. ${number} (${title}) is the only open order that fits.`, {
          role: "ap_reviewer", text: `${number} is for ${formatRupees(value)} before tax, and this invoice bills ${billed}. Is it for ${number}, ${title}?`,
          choices: [
            choice(`Yes, it's ${number}`, { type: "confirm_po", poNumber: number }, "plain"),
            { ...rejectChoice(askSupplier, "no_po"), tone: "plain" },
          ],
        }, { expected: `A PO number. ${number} is for ${formatRupees(value)} before tax`, found: `None printed. ${billed} before tax`, atRisk }),
      ];
    }
    if (candidates.length > 1) {
      const billed = formatRupees(reading.taxable.value ?? 0);
      const numbers = list(candidates.map((candidate) => candidate.number));
      return [
        notRun("R7", "Not checked: waiting for a person to choose the order."),
        fail("R7s", `No order number (PO) is printed, and ${candidates.length} open orders could fit: ${numbers}.`, {
          role: "ap_reviewer", text: `This invoice bills ${billed} before tax. Which order is it for?`,
          choices: [
            ...candidates.map(({ number, title }) => choice(`${number}, ${title}`, { type: "confirm_po", poNumber: number }, "plain")),
            { ...rejectChoice(askSupplier, "no_po"), tone: "plain" },
          ],
        }, { expected: `A PO number. ${numbers} could fit`, found: `None printed. ${billed} before tax`, atRisk }),
      ];
    }
    const sentence = `No order number (PO) is printed, and no open order with ${vendor.name} fits.`;
    return [
      fail("R7", sentence, { role: "procurement", text: `${sentence} Ask the supplier which order this is for?`, choices: [rejectChoice(askSupplier, "no_po")] },
        { expected: "One open order", found: "No PO number", atRisk }),
      notRun("R7s", "Not checked: there is no order to suggest."),
    ];
  }

  const number = order?.number ?? confirmed?.action.poNumber ?? printed;
  const known = confirmed
    ? pass("R7s", `${confirmed.personName} confirmed ${number}.`)
    : pass("R7s", `${printed} is printed on the invoice.`);
  if (order?.status === "open") return [pass("R7", `${order.number} is open and belongs to ${vendor.name}.`), known];

  const sentence = order ? `${order.number} is closed.` : `${number} isn't an order we placed with ${vendor.name}.`;
  return [
    fail("R7", sentence, {
      role: "procurement", text: `${sentence} Ask the supplier for the right PO number?`, choices: [rejectChoice(askSupplier, "no_po")],
    }, { expected: `An open order with ${vendor.name}`, found: order ? `${number}, closed` : `${number}`, atRisk }),
    known,
  ];
}
