# How AP Clerk is built

**One line:** AP Clerk reads messy supplier invoices, checks them against purchase orders, and when one is stuck, asks the right person and rechecks itself.

**One principle:** Claude only *reads*. Fixed rules *decide*. People own every judgement call and the payment itself.

---

## 1. Seven stages

| # | Stage | What happens | Uses AI? |
|---|---|---|---|
| 1 | Receive | Check file type, size and pages. Fingerprint the file. Extract the PDF's own text | No |
| 2 | Read the invoice | Claude returns each field with the exact words it came from. It never sees our records | **Yes** |
| 3 | Check the reading | Sums, quotes found in the PDF text, two independent readings for scans (R1, R2) | Second reading, for scans only |
| 4 | Supplier, tax and duplicates | R3, R4, R5, R6, R6s | No |
| 5 | Match order and delivery | R7, R7s, R8, R8s, R9, R9q, R10 | No |
| 6 | Payment safety | R11, R12, R13 | No |
| 7 | Decide and route | One outcome, one question, one owner | No |

A **recheck** (after a delivery is recorded or a person acts) reruns stages 3 to 7 on the saved reading. It makes no AI call and costs nothing.

**Run state** (Running, Finished, Could not finish) is separate from the **outcome** (Approved, Held, Needs review, Blocked, Rejected). "Could not finish" means the system failed. It is never used for a bad invoice.

---

## 2. The rules

| ID | Name | Passes when | If not | Owner |
|---|---|---|---|---|
| R1 | Valid invoice for us | It is a tax invoice, in rupees, addressed to Aurora Labs, with number, date, supplier and total. The date isn't in the future | Needs review | AP reviewer |
| R2 | Reading is reliable | Quantity x price = line amount; lines = taxable; taxable + tax + round-off = total (each within Rs 1); round-off is at most Rs 1; quoted words were found; two readings of a scan agree | Needs review | AP reviewer |
| R3 | Approved supplier | The supplier matches our list (tax number first, then name or alias) and is approved | Held | Procurement |
| R4 | Tax number | The GSTIN passes its check digit and equals our record | Held | Tax |
| R5 | GST type and rate | Same state: CGST = SGST. Other state: IGST only. Tax = rate x value. The rate equals the rate on the purchase order | Held | Tax |
| R6 | Exact duplicate | Not the identical file, and not the same supplier + cleaned number + financial year as an **approved** invoice | **Blocked** | AP reviewer |
| R6s | Possible duplicate | No other invoice from this supplier has the same total plus the same date or the same digits in its number. Not a corrected copy of an open invoice | Needs review | AP reviewer |
| R7 | Purchase order | The PO number exists, is open and belongs to this supplier | Held | Procurement |
| R7s | Missing PO number | A PO number is printed. If not, and exactly one open order fits: ask | Needs review | AP reviewer |
| R8s | Small price rise | Nothing is above the PO price. A rise within 2%, and within Rs 5,000 in total for the order, needs one person | Needs review | Buyer |
| R8 | Large price rise | Anything beyond that needs two people | Held | Buyer, then finance lead |
| R9 | Goods or work received | Goods: billed quantity <= accepted quantity not yet used. Services: the month's work is confirmed and not yet billed | Held | Receiver (goods), buyer (services) |
| R9q | Which invoice is it for? | It is clear which invoice a delivery belongs to | Needs review | Receiver |
| R10 | Money left on the order | Billed so far + this invoice <= the order's pre-tax value | Held | Procurement, then finance lead |
| R11 | Bank account | The account and IFSC match our record. No other account number is printed and unread. If none is printed: pass with a note | Held | AP reviewer, then finance lead |
| R12 | High-value sign-off | Only if the policy sets an amount: invoices above it have the finance lead's sign-off | Needs review | Finance lead |
| R13 | Invoice age | Only if the policy sets a limit: the invoice isn't older than that | Needs review | AP reviewer |

**Headline order** (which failure is shown first and asked about): R6, R1, R2, R6s, R7s, R11, R3, R4, R5, R7, R8, R10, R8s, R9q, R9, R13, R12.
Every failure is listed. **Approval needs all of them cleared.** The outcome is the headline rule's outcome.

### Details that matter

- **Cleaned number:** uppercase, letters and digits only. "INV 1987" and "INV-1987" are the same. The year is part of the key, because GST numbers must be unique within a financial year (April to March).
- **Rejected invoices** never block a corrected one. Resending an identical file is caught unless the earlier run was rejected.
- **A monthly bill for the same amount is not a duplicate:** a different date and different digits.
- **When R1 stops on something basic** (not a tax invoice, wrong currency, wrong company) or R3 doesn't know the supplier, later checks are marked "not run", not "failed".
- **Finding an order when no number is printed:** the supplier's open orders where every invoice line fits, or where one bundled line equals the full order value (within Rs 1). One fit: suggest it (R7s). None or several: R7, listing the candidates.
- **No PO number offers two equal buttons:** "Yes, it's PO-2011" and "Reject and ask the supplier for the PO number". Many organisations run a "No PO, No Pay" policy.
- **Matching lines:** item code, then cleaned description with the same unit, then one bundled line equal to the full order value. A line that matches nothing (such as freight) counts as an extra charge: its whole amount is a price rise.
- **Units:** the invoice, the order and the receipt must use the same unit. "120 packets" never covers "120 boxes".
- **Price below the order:** pass, with a note.
- **Price rises are counted per order.** Ten small rises on one order can't add up unnoticed.
- **Accepted price rises don't use up the order's value** (R10 excludes them), so the same rupee is never flagged twice.
- **Pre-tax:** R8, R9 (services) and R10 compare amounts before tax.

### Whose goods are they? (R9 and R9q)

1. Free quantity = accepted on all receipts for the line, minus quantity on approved invoices.
2. If the invoice names a delivery challan, only receipts with that challan count.
3. If another open invoice names a challan, the quantity received on that challan is kept for it.
4. If this invoice fits in what is free, but this invoice plus the other open invoices without a challan do not all fit, the app **asks which invoice the delivery is for (R9q). It never guesses.**
5. An invoice held for its bank details still keeps its claim, so a later invoice can't take its goods.

The result must not depend on the order in which invoices are checked.

### Who may do what

| Action | Who | Two people? |
|---|---|---|
| Confirm PO, match a line, correct a field, not a duplicate, replace the earlier copy, accept age, record a credit note | AP reviewer | |
| Accept a small price rise | Buyer | |
| Accept a large price rise | Buyer, then finance lead | Yes |
| Increase the PO | Procurement, then finance lead | Yes |
| Bank: "misprint, pay the account on file" | AP reviewer, then finance lead | Yes |
| Bank: "genuine change, update our record" | AP reviewer, then finance lead | Yes |
| Record a delivery, say which invoice it is for | Receiver only | |
| Confirm a month's service | Buyer | |
| High-value sign-off | Finance lead | |
| Reject | Whoever the question is for | |

- AP and the buyer can never confirm that goods arrived.
- Money never goes to an account just because it is printed on an invoice.
- There is no "approve anyway" for a duplicate, a missing receipt or a bank mismatch.
- The server decides who is acting. The people are simulated and the screens say so. Real use needs company logins.

---

## 3. Policy

A visitor can paste a policy in plain English. Claude proposes values for **five settings only** (`PolicySettings`), each with the sentence it came from. Code then checks that the quoted sentence is really in the text and that the value is inside the limits.

| Setting | Default | Policy may set |
|---|---|---|
| Small price rise, percent | 2 | 0 to 2 |
| Small price rise, rupees per order | 5,000 | 0 to 5,000 |
| Missing PO number | ask a person | ask, or reject |
| Finance lead signs above | off | any amount |
| Oldest invoice accepted | off | any number of days |

**A policy can tighten a limit. It can never loosen one.** These are always on: duplicates, bank account, goods received, missing fields, order balance, "a price rise needs a person", "a missing PO needs a person", supplier and tax number, and separate people.

Every sentence is shown as *applied*, *always on*, *can't do this yet* or *unclear*. Before going live the new version is tested on past decisions (each run stores its facts, so this makes no AI call), and a different person approves it. Old decisions keep the version they were made under.

---

## 4. Trusting the reading

| Signal | Digital PDF | Scan or photo |
|---|---|---|
| Quoted words found in the PDF's own text | Main check | Not possible |
| Two independent readings agree on the critical fields | | Main check |
| Sums add up | Yes | Yes |
| Claude's own confidence | Never used | Never used |

Amounts come back as printed ("1,20,360.00") and code converts them. Hidden or visible instructions in a PDF can't approve anything: Claude has no tools, sees none of our records and only fills in fields. Instruction-like text and unread account numbers are reported by code.

---

## 5. Code map

| Folder | What it does |
|---|---|
| `lib/types.ts` | The shared vocabulary |
| `lib/rules/` | One small file per rule, plus `index.ts` with `evaluate(facts)`. Pure functions: no database, no clock, no AI |
| `lib/reading/` | Claude's reading: schema, prompt, converting printed text to values, quality checks |
| `lib/db/` | Tables and queries. Plain SQL through `pg` |
| `lib/service/` | Runs the stages, applies people's actions, records deliveries, tests policies |
| `lib/demo/` | The demo company, sample invoices and the invoice maker |
| `app/` | Screens and API routes |
| `tests/` | Rule tests, database tests, browser tests |

### Module boundaries

```ts
// lib/money.ts
formatRupees(paise: number): string               // 12036000 -> "₹1,20,360"; shows paise only when not zero
parseAmount(text: string): number | null          // "Rs. 1,20,360.00" -> 12036000; handles lakh and western commas, (), Cr/Dr, trailing "/-"

// lib/text.ts
cleanNumber(text: string | null): string          // "INV 1987" -> "INV1987"
financialYear(date: string): string               // "2026-12-28" -> "2026-27"
digitsOf(text: string | null): string             // "CFS/041" -> "41"
normalizeUnit(text: string | null): string        // "Nos", "pcs", "Pieces" -> "piece"; "Boxes" -> "box"
isValidGstin(gstin: string): boolean              // format and check digit

// lib/people.ts
ROLES_FOR: Record<ActionType, Role[]>             // two entries = two different people, in that order
personFor(role: Role): Person

// lib/rules/index.ts
evaluate(facts: Facts): Decision
// lib/rules/catalog.ts
RULES: { id, name, sentence, ifNot, role }[]      // used by the "How it works" screen
HEADLINE_ORDER: RuleId[]

// lib/reading/index.ts
readInvoice(file: { bytes: Uint8Array; mime: Mime }, opts?: { onProgress?: (text: string) => void }): Promise<ReadResult>
inspectFile(bytes, mime): Promise<{ pages: number; text: string[]; isScan: boolean }>
readPolicy(text: string): Promise<{ draft: PolicyDraft; usage: AiUsage }>

// lib/demo/invoice-pdf.ts
renderInvoice(spec: InvoiceSpec): Promise<Uint8Array>
specToReading(spec: InvoiceSpec): Reading         // the true values, for tests
// lib/demo/examples.ts
EXAMPLES: Example[]                               // the buttons on the first screen
// lib/demo/scenarios.ts
SCENARIOS: Scenario[]                             // every test case with its expected outcome
```

---

## 6. Examples on the first screen

| Key | File(s) | What it shows | Expected |
|---|---|---|---|
| `messy` | NOS-360, tilted scan, one bundled line "Office furniture set as per order", no PO number, Rs 76,000 + 18% IGST = Rs 89,680 | The mess in the brief | Needs review: "Is this PO-2011?" then Approved |
| `delivery` | SBP-801 (4,000), SBP-802 (3,500), SBP-803 (2,500, different bank account) cartons on PO-2015 at Rs 96, 5% GST | One delivery, three invoices | All held. Record 10,000: first two Approved, third still Held for its bank |
| `duplicate` | "INV 1987", scan of the bill approved on 12 Dec, Rs 7,31,600 | A disguised duplicate | Blocked |
| `split` | CFS/083, December, Rs 3,50,000 + 18% on PO-2003 | An order split across invoices | Held: Rs 50,000 over |
| `short` | NOS-355, 100 chairs at Rs 4,200, 80 received | Billed more than received | Held, then Approved after 20 more arrive |
| `bank` | SBP-774, 2,000 boxes at Rs 48, different bank account | Changed bank details | Held |
| `clean` | DF/2612, 120 boxes at Rs 850 | Nothing wrong | Approved, Rs 1,20,360 |

Starting an example again first clears that example's earlier runs, receipts and approvals, so it always starts fresh. "Send it again" deliberately doesn't.

---

## 7. Database

Plain Postgres. Every table is keyed by `workspace_id`. A visitor's workspace is a private copy of the demo data, found through a random id in an http-only cookie. Every query filters by it.

| Table | Holds |
|---|---|
| `workspaces` | id, kind (visitor, test), spending pool, created_at |
| `vendors`, `purchase_orders`, `po_lines` | Reference data |
| `receipts`, `receipt_lines`, `service_confirmations` | What arrived. A GRN or challan can't be recorded twice |
| `documents` | The file, its fingerprint and page count |
| `runs` | One invoice's journey: state, outcome, reading, quality, decision, facts, cost |
| `run_stages` | Live progress, so a dropped connection can be reopened |
| `attempts` | Every evaluation, so the screen can show what changed |
| `decisions` | What people did, append-only |
| `approvals` | **Unique** on workspace, supplier, cleaned number, financial year |
| `po_changes`, `vendor_changes` | Two-person changes |
| `policy_versions` | Settings, source text, author, approver |
| `events` | The timeline |
| `spend` | Every AI call: reserved, then actual cost |

**Approve exactly once.** Each evaluation runs in one transaction that first locks the supplier row and the order row. Two invoices racing for the last of an order can't both win: the second waits, sees the new balance and is held. The unique key on `approvals` is the second lock.

---

## 8. Spending

| Pool | Limit | Who |
|---|---|---|
| `reviewer` | $11 | Zamp's private link |
| `owner` | $2.50 | Rehearsals |
| `testing` | $4.50 | Tests |
| `public` | $2 | Everyone else, 15 readings per visitor |

Before each AI call the app reserves the most it could cost. If the pool can't cover it, the call isn't made. Examples then use a saved reading, clearly labelled. Uploads say that live reading is paused.

---

## 9. Deliberately not covered

TDS, advances, reverse charge, GSTR-2B matching, posting credit notes to a ledger, e-invoice QR checks, foreign currency, real email intake, real logins. The screens say so.
