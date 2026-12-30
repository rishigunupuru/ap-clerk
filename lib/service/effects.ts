/** What a person's answer changes in our records. When two people must agree, nothing changes until the second one has. */
import type { Query } from "../db/client";
import { addHumanDecision, listHumanDecisions } from "../db/decisions";
import { addEvent } from "../db/events";
import { addOrderIncrease } from "../db/orders";
import { addServiceConfirmation } from "../db/receipts";
import type { StoredRun } from "../db/runs";
import { addBankChange } from "../db/vendors";
import { PEOPLE } from "../demo/data";
import { formatRupees } from "../money";
import { applyCorrections, twoPeople } from "../rules/decisions";
import { ending } from "../rules/words";
import { cleanNumber } from "../text";
import type { Decision, HumanDecision } from "../types";
import { reasonIn } from "./action-words";
import { todayInIndia } from "./clock";
import { ServiceError } from "./errors";

export async function applyEffects(q: Query, ws: string, run: StoredRun, asked: Decision, made: HumanDecision): Promise<void> {
  const { action } = made;
  switch (action.type) {
    case "confirm_service":
      return addServiceConfirmation(q, ws, { poNumber: asked.poNumber!, month: action.month, amount: action.amount, confirmedBy: made.personName });
    case "replace_earlier":
      return rejectEarlierCopy(q, ws, action.runId, made);
    case "raise_po":
      return raiseOrder(q, ws, run.id, asked.poNumber!, made);
    case "bank_genuine":
      return changeBank(q, ws, run, asked.vendorCode!, made);
  }
}

/** The earlier copy is checked again afterwards, together with the supplier's other open invoices. */
async function rejectEarlierCopy(q: Query, ws: string, earlierId: string, made: HumanDecision) {
  const person = PEOPLE.find((one) => one.id === made.personId)!;
  await addHumanDecision(q, ws, earlierId, { type: "reject", why: "wrong_invoice", reason: "A corrected copy replaced it" }, person);
}

async function raiseOrder(q: Query, ws: string, runId: string, poNumber: string, made: HumanDecision) {
  const { first, second } = twoPeople(await listHumanDecisions(q, ws, runId), ["raise_po"]);
  if (made.action.type !== "raise_po" || !first || second?.id !== made.id) return;
  const { amount } = made.action;
  await addOrderIncrease(q, ws, { runId, poNumber, amount, requestedBy: first.personId, approvedBy: second.personId, reason: reasonIn(first.action) });
  await addEvent(q, ws, { runId, whoKind: "system", who: "AP Clerk", text: `${poNumber} was raised by ${formatRupees(amount)}.` });
}

/** Our record only ever gets an account that is printed in full, with its IFSC. */
async function changeBank(q: Query, ws: string, run: StoredRun, vendorCode: string, made: HumanDecision) {
  const { reading } = applyCorrections(run.reading!, run.quality!, await listHumanDecisions(q, ws, run.id), todayInIndia());
  const bankAccount = cleanNumber(reading.bankAccount.value);
  const ifsc = cleanNumber(reading.ifsc.value);
  if (!/^\d{9,18}$/.test(bankAccount) || !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
    throw new ServiceError(400, "The invoice doesn't show the new account number and IFSC in full, so our record can't be changed from it.");
  }
  const { first, second } = twoPeople(await listHumanDecisions(q, ws, run.id), ["bank_misprint", "bank_genuine"]);
  if (!first || second?.id !== made.id) return;
  await addBankChange(q, ws, { runId: run.id, vendorCode, bankAccount, ifsc, requestedBy: first.personId, approvedBy: second.personId, reason: reasonIn(first.action) });
  await addEvent(q, ws, { runId: run.id, whoKind: "system", who: "AP Clerk", text: `Our record for this supplier now has the account ${ending(bankAccount)}.` });
}
