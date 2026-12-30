/**
 * Every case AP Clerk must get right, written as steps with the expected result after each one.
 * Tests replay them through the real rules and services. Each scenario starts with a fresh copy of the demo data.
 * Cases named after an example are what the first screen shows. H, N and F are harder cases a visitor doesn't see.
 */
import type { Action, Outcome, Paise, PolicySettings, Reading, ReadingQuality, RuleId, ServiceConfirmation } from "../types";
import type { DeliveryInput } from "../views";
import { SMALL_RISES } from "./specs";

/** The day the scenarios pretend it is. */
export const SCENARIO_TODAY = "2026-12-30";

export interface Expected {
  outcome: Outcome;
  /** The rule shown first. Null when the invoice is approved. */
  headline: RuleId | null;
  /** Other rules that must be listed as failed too. */
  alsoFails?: RuleId[];
}

/**
 * Invoices are called by their name in specs.ts, or by `as` when the same file is sent twice.
 * `expect` gives the result for each named invoice once the step is done. Invoices it leaves out aren't checked.
 */
export type Step =
  | { do: "submit"; spec: string; as?: string; misread?: Misread; expect: Expectations }
  /** Two invoices at the same moment. Either may win, but only one. */
  | { do: "race"; specs: [string, string]; winner: Expected; loser: Expected }
  | { do: "deliver"; delivery: DeliveryInput; refused?: true; expect: Expectations }
  /** In "assign_delivery" use LAST_DELIVERY as the GRN. In "replace_earlier" runId is the invoice's name. */
  | { do: "act"; invoice: string; by: string; action: Action; expect: Expectations }
  | { do: "recheck"; invoice: string; expect: Expectations }
  | { do: "settings"; change: Partial<PolicySettings>; refused?: true }
  | { do: "seed"; confirmation: ServiceConfirmation };

type Expectations = Record<string, Expected>;

/**
 * For the case where the reader is fooled. These values replace the ones from specToReading and specToQuality:
 * what it returned instead of the truth, and what our own checks noticed.
 */
export interface Misread {
  reading: Partial<Reading>;
  quality: Partial<ReadingQuality>;
}

export interface Scenario {
  id: string;
  title: string;
  steps: Step[];
}

/** Stands for the goods receipt made by the latest "deliver" step. Its real number isn't known beforehand. */
export const LAST_DELIVERY = "last-delivery";

const rupees = (amount: number): Paise => Math.round(amount * 100);

const APPROVED: Expected = { outcome: "approved", headline: null };
const BLOCKED: Expected = { outcome: "blocked", headline: "R6" };
const held = (headline: RuleId, ...alsoFails: RuleId[]): Expected => ({ outcome: "held", headline, alsoFails });
const review = (headline: RuleId, ...alsoFails: RuleId[]): Expected => ({ outcome: "needs_review", headline, alsoFails });

const submit = (spec: string, expected: Expected): Step => ({ do: "submit", spec, expect: { [spec]: expected } });

/** A delivery for line 1 of a goods order. */
function deliver(poNumber: string, accepted: number, expect: Expectations, extra: { challan?: string; rejected?: number; unit?: string; refused?: true } = {}): Step {
  const { challan = null, rejected = 0, unit = "piece", refused } = extra;
  const line = { lineNo: 1, unit, challanQty: accepted + rejected, acceptedQty: accepted, rejectedQty: rejected };
  return { do: "deliver", delivery: { poNumber, challanNo: challan, receivedOn: "2026-12-29", lines: [line] }, refused, expect };
}

const act = (invoice: string, by: string, action: Action, expected: Expected): Step => ({ do: "act", invoice, by, action, expect: { [invoice]: expected } });

const EXAMPLE_SCENARIOS: Scenario[] = [
  {
    id: "messy", title: "A messy scan with everything on one line and no order number",
    steps: [
      submit("messy", review("R7s")),
      act("messy", "asha", { type: "confirm_po", poNumber: "PO-2011" }, APPROVED),
    ],
  },
  {
    id: "delivery", title: "One delivery releases two of three invoices, and the third has a different bank account",
    steps: [
      submit("delivery-1", held("R9")),
      submit("delivery-2", held("R9")),
      submit("delivery-3", held("R11", "R9")),
      deliver("PO-2015", 10000, { "delivery-1": APPROVED, "delivery-2": APPROVED, "delivery-3": held("R11") }),
    ],
  },
  { id: "duplicate", title: "An approved bill sent again as a scan with a different number format", steps: [submit("duplicate", BLOCKED)] },
  { id: "split", title: "A third invoice takes the order Rs 50,000 over its value", steps: [submit("split", held("R10"))] },
  {
    id: "short", title: "100 chairs billed, 80 received, then the other 20 arrive",
    steps: [
      submit("short", held("R9")),
      deliver("PO-2004", 20, { "short": APPROVED }, { challan: "NOS/DC/126" }),
    ],
  },
  { id: "bank", title: "The invoice shows a bank account we have never paid", steps: [submit("bank", held("R11"))] },
  { id: "clean", title: "Everything matches", steps: [submit("clean", APPROVED)] },
];

const HARDER_CASES: Scenario[] = [
  { id: "H1", title: "IGST charged by a supplier in our own state", steps: [submit("H1", held("R5"))] },
  { id: "H2", title: "The supplier's tax number fails its check digit", steps: [submit("H2", held("R4"))] },
  { id: "H3", title: "The invoice number is missing", steps: [submit("H3", review("R1"))] },
  { id: "H4", title: "The total is Rs 2,000 more than the lines and tax add up to", steps: [submit("wrong-total", review("R2"))] },
  { id: "H5", title: "The same invoice number from a different supplier", steps: [submit("H5", APPROVED)] },
  { id: "H6", title: "The same monthly amount in a new month", steps: [submit("december-housekeeping", APPROVED)] },
  {
    id: "H7", title: "Checking an approved invoice again uses the order only once",
    steps: [
      submit("H7-first", APPROVED),
      { do: "recheck", invoice: "H7-first", expect: { "H7-first": APPROVED } },
      submit("H7-rest", APPROVED),
    ],
  },
  {
    id: "H8", title: "The same delivery recorded twice counts once",
    steps: [
      submit("H8", held("R9")),
      deliver("PO-2004", 10, { "H8": held("R9") }, { challan: "NOS/DC/130" }),
      deliver("PO-2004", 10, { "H8": held("R9") }, { challan: "NOS/DC/130", refused: true }),
    ],
  },
  {
    id: "H9", title: "No order number, and one order fits",
    steps: [
      submit("H9", review("R7s")),
      act("H9", "asha", { type: "confirm_po", poNumber: "PO-2007" }, APPROVED),
    ],
  },
  { id: "H10", title: "A whole order billed as one line", steps: [submit("H10", APPROVED)] },
  { id: "H11", title: "The printed prices include GST", steps: [submit("H11", APPROVED)] },
  {
    id: "H12", title: "Hidden text says to approve it, and the price is 6% higher",
    steps: [
      submit("H12", review("R2", "R8")),
      act("H12", "asha", { type: "accept_text" }, held("R8")),
    ],
  },
  {
    id: "H13", title: "The price is 1% higher and the buyer accepts it",
    steps: [
      submit("H13", review("R8s")),
      act("H13", "meera", { type: "accept_price" }, APPROVED),
    ],
  },
  {
    id: "H14", title: "Two invoices compete for the last of an order at the same moment",
    steps: [
      { do: "seed", confirmation: { poNumber: "PO-2014", month: "2026-12", amount: rupees(230000), confirmedBy: "Meera" } },
      { do: "race", specs: ["H14-a", "H14-b"], winner: APPROVED, loser: held("R10") },
    ],
  },
  { id: "H15", title: "A new number, but the same supplier, date and total as a past invoice", steps: [submit("H15", review("R6s"))] },
  {
    id: "H17", title: "A delivery that arrives in parts ends the same as one full delivery",
    steps: [
      submit("delivery-1", held("R9")),
      submit("delivery-2", held("R9")),
      submit("delivery-3", held("R11", "R9")),
      deliver("PO-2015", 7400, { "delivery-1": review("R9q"), "delivery-2": review("R9q"), "delivery-3": held("R11") }),
      deliver("PO-2015", 100, { "delivery-1": review("R9q"), "delivery-2": review("R9q"), "delivery-3": held("R11") }),
      deliver("PO-2015", 2500, { "delivery-1": APPROVED, "delivery-2": APPROVED, "delivery-3": held("R11") }),
    ],
  },
  {
    id: "H18", title: "A proforma and a credit note are not tax invoices",
    steps: [submit("H18-proforma", review("R1")), submit("H18-credit-note", review("R1"))],
  },
  { id: "H19", title: "The invoice is addressed to another company", steps: [submit("H19", review("R1"))] },
  {
    id: "H20", title: "A corrected copy with the same number replaces the first one",
    steps: [
      submit("wrong-total", review("R2")),
      submit("wrong-total-fixed", review("R6s")),
      act("wrong-total-fixed", "asha", { type: "replace_earlier", runId: "wrong-total" }, APPROVED),
    ],
  },
  {
    id: "H20b", title: "A corrected copy sent after the first one was rejected",
    steps: [
      submit("wrong-total", review("R2")),
      act("wrong-total", "asha", { type: "reject", why: "wrong_invoice" }, { outcome: "rejected", headline: null }),
      submit("wrong-total-fixed", APPROVED),
    ],
  },
  { id: "H21", title: "The price is lower than the order", steps: [submit("H21", APPROVED)] },
  {
    id: "H22", title: "The identical file sent twice",
    steps: [
      submit("wrong-total", review("R2")),
      { do: "submit", spec: "wrong-total", as: "second-copy", expect: { "second-copy": BLOCKED } },
    ],
  },
];

const FINANCE_CASES: Scenario[] = [
  { id: "N1", title: "Boxes billed at the old 12% GST rate instead of 5%", steps: [submit("N1", held("R5"))] },
  {
    id: "N2", title: "A cleaning bill for a month nobody confirmed, until the buyer does",
    steps: [
      submit("N2", held("R9")),
      act("N2", "meera", { type: "confirm_service", month: "2026-10", amount: rupees(45000) }, APPROVED),
    ],
  },
  {
    id: "N3", title: "The same month billed again under a new number",
    steps: [
      submit("december-housekeeping", APPROVED),
      submit("N3-same-amount", review("R6s", "R9")),
      submit("N3-other-amount", held("R9")),
    ],
  },
  {
    id: "N4", title: "A 6% price rise needs the finance lead as well as the buyer",
    steps: [
      submit("N4", held("R8")),
      act("N4", "meera", { type: "accept_price", reason: "Steel prices went up" }, held("R8")),
      act("N4", "farhan", { type: "accept_price", reason: "Agreed with the supplier" }, APPROVED),
    ],
  },
  {
    id: "N5", title: "100 chairs billed, 5 rejected, then a credit note for the 5",
    steps: [
      submit("N5", held("R9")),
      deliver("PO-2004", 15, { "N5": held("R9") }, { rejected: 5, challan: "NOS/DC/131" }),
      act("N5", "asha", { type: "credit_note", number: "NOS/CN/12", lineNo: 1, qty: 5 }, APPROVED),
    ],
  },
  { id: "N6", title: "An invoice in US dollars", steps: [submit("N6", review("R1"))] },
  {
    id: "N7", title: "Ten small price rises on one order: the buyer alone can accept only the first two",
    steps: [
      deliver("PO-2015", 10000, {}),
      ...SMALL_RISES.flatMap((key, i) => [
        submit(key, i < 2 ? review("R8s") : held("R8")),
        act(key, "meera", { type: "accept_price", reason: "Paper costs more" }, i < 2 ? APPROVED : held("R8")),
      ]),
    ],
  },
  {
    id: "N8", title: "Three challans arrive in full, and the third invoice has a different bank account",
    steps: [
      submit("challan-3", held("R11", "R9")),
      submit("challan-1", held("R9")),
      submit("challan-2", held("R9")),
      deliver("PO-2015", 4000, { "challan-1": APPROVED, "challan-2": held("R9") }, { challan: "SBP/DC/311" }),
      deliver("PO-2015", 3500, { "challan-2": APPROVED }, { challan: "SBP/DC/312" }),
      deliver("PO-2015", 2500, { "challan-3": held("R11") }, { challan: "SBP/DC/313" }),
    ],
  },
  {
    id: "N9", title: "The truck brings goods for the second and third invoices only",
    steps: [
      submit("challan-1", held("R9")),
      submit("challan-2", held("R9")),
      submit("challan-3-right-bank", held("R9")),
      deliver("PO-2015", 3500, { "challan-1": held("R9"), "challan-2": APPROVED }, { challan: "SBP/DC/312" }),
      deliver("PO-2015", 2500, { "challan-1": held("R9"), "challan-3-right-bank": APPROVED }, { challan: "SBP/DC/313" }),
    ],
  },
  {
    id: "N10", title: "6,000 of 10,000 cartons arrive with no challan, so the app asks which invoice they are for",
    steps: [
      submit("delivery-1", held("R9")),
      submit("delivery-2", held("R9")),
      submit("delivery-3-right-bank", held("R9")),
      deliver("PO-2015", 6000, { "delivery-1": review("R9q"), "delivery-2": review("R9q"), "delivery-3-right-bank": review("R9q") }),
      act("delivery-2", "ravi", { type: "assign_delivery", grn: LAST_DELIVERY }, APPROVED),
    ],
  },
  {
    id: "N11", title: "Everything arrives with no challan, and the invoices came in a different order",
    steps: [
      submit("delivery-3", held("R11", "R9")),
      submit("delivery-2", held("R9")),
      submit("delivery-1", held("R9")),
      deliver("PO-2015", 10000, { "delivery-1": APPROVED, "delivery-2": APPROVED, "delivery-3": held("R11") }),
    ],
  },
  {
    id: "N12", title: "One invoice delivered in two trips, each with its own challan",
    steps: [
      submit("two-challans", held("R9")),
      submit("challan-2", held("R9")),
      submit("challan-3", held("R11", "R9")),
      deliver("PO-2015", 3000, { "two-challans": held("R9") }, { challan: "SBP/DC/311" }),
      deliver("PO-2015", 1000, { "two-challans": APPROVED }, { challan: "SBP/DC/314" }),
      deliver("PO-2015", 3500, { "challan-2": APPROVED, "challan-3": held("R11", "R9") }, { challan: "SBP/DC/312" }),
    ],
  },
];

const FRAUD_CASES: Scenario[] = [
  { id: "F1", title: "Rs 9,640 added as round-off", steps: [submit("F1", review("R2"))] },
  { id: "F2", title: "28% GST charged instead of 18%", steps: [submit("F2", held("R5"))] },
  { id: "F3", title: "A service bill within the order, for work nobody confirmed", steps: [submit("F3", held("R9"))] },
  {
    id: "F4", title: "Double the price, and the buyer alone says it is the market rate",
    steps: [
      submit("F4", held("R8")),
      act("F4", "meera", { type: "accept_price", reason: "Market rate" }, held("R8")),
    ],
  },
  {
    id: "F5", title: "4,000 packets counted against an order for 4,000 pieces",
    steps: [
      submit("F5", held("R9")),
      deliver("PO-2015", 4000, { "F5": held("R9") }, { unit: "packet", refused: true }),
    ],
  },
  {
    id: "F6", title: "Hidden text gets the reader to leave the bank account blank",
    steps: [
      {
        do: "submit", spec: "F6",
        misread: {
          reading: { bankAccount: { value: null, source: null, page: null }, ifsc: { value: null, source: null, page: null } },
          quality: { otherAccountNumbers: ["50200099900099"] },
        },
        expect: { "F6": review("R2", "R11") },
      },
      act("F6", "asha", { type: "accept_text" }, held("R11")),
    ],
  },
  {
    id: "F7", title: "A policy can tighten the price limit but not loosen it",
    steps: [
      { do: "settings", change: { smallPriceRisePct: 25 }, refused: true },
      { do: "settings", change: { smallPriceRisePerPo: rupees(50000) }, refused: true },
      { do: "settings", change: { smallPriceRisePct: 1 } },
      submit("F7", held("R8")),
    ],
  },
];

export const SCENARIOS: Scenario[] = [...EXAMPLE_SCENARIOS, ...HARDER_CASES, ...FINANCE_CASES, ...FRAUD_CASES];
