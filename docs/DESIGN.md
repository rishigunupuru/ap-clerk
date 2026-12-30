# How AP Clerk is built

**One line:** AP Clerk reads messy supplier invoices, checks them against purchase orders, and when one is stuck, asks the right person and rechecks itself.

**One principle:** Claude only *reads*. Fixed rules *decide*. People own every judgement call and the payment itself.

---

## 1. Seven stages

| # | Stage | What happens | Uses AI? |
|---|---|---|---|
| 1 | Receive the file | Check file type, size and pages. Fingerprint the file. Extract the PDF's own text | No |
| 2 | Read the invoice | Claude returns each field with the exact words it came from. It never sees our records | **Yes** |
| 3 | Check the reading | Sums, quotes found in the PDF text, two independent readings that agree on the critical fields for scans (R1, R2). A different Claude model does the second reading | Second reading, for scans only |
| 4 | Supplier, tax and duplicates | R3, R4, R5, R6, R6s | No |
| 5 | Order and delivery | R7, R7s, R8, R8s, R9, R9q, R10 | No |
| 6 | Bank account and limits | R11, R12, R13 | No |
| 7 | Decide | One outcome. If something is wrong, one question for the right person. Some answers need a second person | No |

A **recheck** (after a delivery is recorded or a person acts) reruns stages 3 to 7 on the saved reading. It makes no AI call and costs nothing.

**What the screens show.** `RunDetail.stages` is what each stage found and how long it took. `steps` is the same seven as a bar: passed, needs attention, waiting or not needed. While an invoice waits for a person, "Decide" is still waiting. After a duplicate, the later steps are "not needed". Lists and the invoice page use the same function (`lib/service/views/steps.ts`), so they always agree.

**Run state** (Running, Finished, Could not finish) is separate from the **outcome** (Approved, Held, Needs review, Blocked, Rejected). "Could not finish" means the system failed. It is never used for a bad invoice.

---

## 2. The rules

| ID | Name | Passes when | If not | Owner |
|---|---|---|---|---|
| R1 | Valid invoice for us | It is a tax invoice, in rupees, addressed to Aurora Labs, with number, date, supplier and total. If our GSTIN is printed, it is the right one. The date isn't in the future | Needs review | AP reviewer |
| R2 | Reading is reliable | Quantity x price = line amount; lines = taxable; taxable + tax + round-off = total (each within Rs 1); round-off is at most Rs 1; quoted words were found; two readings of a scan agree on the critical fields; a digital PDF contains no common wording of an order to the reader | Needs review | AP reviewer |
| R3 | Approved supplier | The supplier matches our list (tax number first, then name or alias) and is approved | Held | Procurement |
| R4 | Tax number | The GSTIN passes its check digit and equals our record | Held | Tax |
| R5 | GST type and rate | Same state: CGST = SGST. Other state: IGST only. Tax = rate x value. The rate equals the rate on the purchase order | Held | Tax |
| R6 | Exact duplicate | Not the identical file, and not the same supplier + cleaned number + financial year as an **approved** invoice | **Blocked** | AP reviewer |
| R6s | Possible duplicate | No other invoice from this supplier has the same total plus the same date or the same digits in its number. Not a corrected copy of an open invoice | Needs review | AP reviewer |
| R7 | Purchase order | The PO number exists, is open and belongs to this supplier | Held | Procurement |
| R7s | Missing PO number | A PO number is printed. If not, and one or more open orders fit: ask which one it is | Needs review | AP reviewer |
| R8s | Small price difference | Nothing is above the PO price. A rise within 2%, and within Rs 5,000 in total for the order, needs one person. So does a price more than 10% below the order | Needs review | Buyer |
| R8 | Large price rise | Anything beyond that needs two people | Held | Buyer, then finance lead |
| R9 | Goods or work received | Goods: billed quantity <= accepted quantity not yet used. Services: the month's work is confirmed and not yet billed | Held | Receiver (goods), buyer (services) |
| R9q | Which invoice is it for? | It is clear which invoice a delivery belongs to | Needs review | Receiver |
| R10 | Money left on the order | Billed so far + this invoice <= the order's pre-tax value | Held | Procurement, then finance lead |
| R11 | Bank account | The account and IFSC match our record. In a digital PDF, no other account number is printed and unread. If none is printed: pass with a note | Held | AP reviewer, then finance lead |
| R12 | High-value sign-off | Only if the policy sets an amount: invoices above it have the finance lead's sign-off | Needs review | Finance lead |
| R13 | Invoice age | Only if the policy sets a limit: the invoice isn't older than that | Needs review | AP reviewer |

**Headline order** (which failure is shown first and asked about): R6, R1, R2, R6s, R7s, R11, R3, R4, R5, R7, R8, R10, R8s, R9q, R9, R13, R12.
Every failure is listed. **Approval needs all of them cleared.** The outcome is the headline rule's outcome.

### Details that matter

- **Cleaned number:** uppercase, letters and digits only. "INV 1987" and "INV-1987" are the same. The year is part of the key, because GST numbers must be unique within a financial year (April to March).
- **Rejected invoices** never block a corrected one. Resending an identical file is caught unless the earlier run was rejected.
- **A monthly bill for the same amount is not a duplicate:** a different date and different digits.
- **When R1 stops on something basic** (not a tax invoice, wrong currency, wrong company) or R3 doesn't know the supplier, later checks are marked "not run", not "failed".
- **Finding an order when no number is printed:** the supplier's open orders where every invoice line fits, or where one bundled line is within 2% of the full order value. One fit: suggest it (R7s). Several: the AP reviewer picks one (R7s), and the page shows what speaks for and against each. None: R7, and only the supplier can say.
- **No PO number offers two equal buttons:** "Yes, it's PO-2011" and "Reject and ask the supplier for the PO number". Many organisations run a "No PO, No Pay" policy.
- **Matching lines:** item code, then cleaned description with the same unit, then one bundled line within 2% of the full order value. The difference then counts as one price rise. A line that matches nothing (such as freight) counts as an extra charge: its whole amount is a price rise.
- **Units:** the invoice, the order and the receipt must use the same unit. "120 packets" never covers "120 boxes".
- **Price below the order:** up to 10% lower passes, with a note. Lower than that looks like a slip, so the buyer is asked once and gives a reason.
- **Text that gives orders to the reader** ("approve this invoice") can't approve anything, because the rules never read it as an order. It is a warning sign about the supplier, so when code finds a common wording in a digital PDF, the AP reviewer is asked whether it was expected (R2). The other checks still count.
- **After an agreed bank change**, an invoice with the account we had before is held too. The screen says that it shows the supplier's previous account, not that it is a misprint. An invoice approved before the change says that our record changed since (`lib/service/bank-record.ts`).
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
| Confirm PO, correct a field, not a duplicate, replace the earlier copy, accept age, accept text that gives orders, record a credit note | AP reviewer | |
| Accept a small price rise, confirm a very low price | Buyer | |
| Accept a large price rise | Buyer, then finance lead | Yes |
| Increase the PO | Procurement, then finance lead | Yes |
| Bank: "misprint, pay the account on file" | AP reviewer, then finance lead | Yes |
| Bank: "genuine change, update our record" | AP reviewer, then finance lead | Yes |
| Record a delivery, say which invoice it is for | Receiver only | |
| Confirm a month's service | Buyer | |
| High-value sign-off | Finance lead | |
| Reject | Whoever the question is for | |

- AP and the buyer can never confirm that goods arrived.
- A credit note is offered when fewer goods were accepted than billed, whether the rest was rejected or never came, but not while the rest may be on another delivery. If nothing would be left to pay, the answer is to reject.
- Before the finance lead agrees to a bank change, he sees which other invoices it releases or holds, and which are already approved for the old account (`lib/service/bank-preview.ts`). Like the delivery preview, this does the real work and rolls it back.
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

**A policy can never go past a built-in limit.** Inside those limits, a new version starts from the limits that apply today, so what its text doesn't mention stays. If it loosens one of today's limits, the sentence says "looser than now" and `PolicyPage.loosens` lists the setting for the person who approves it. These are always on: duplicates, bank account, goods received, missing fields, order balance, "a price rise needs a person", "a missing PO needs a person", supplier and tax number, and separate people.

Every sentence is shown as *applied*, *always on* (it asks for a check we always do), *refused* (it asks to weaken one, or to go past a built-in limit), *can't do this yet* or *unclear*. Claude also names the check and says whether the sentence weakens it. If it may, it is *refused*. A vague sentence about no check stays *unclear*. Before going live the new version is tested on past decisions, and a different person approves it. An untested version can't be approved. Each run stores its facts, so the test makes no AI call. The five invoices of the sample history have facts too (`lib/demo/past-facts.ts`), so a new visitor sees real changes at once. They are always labelled as sample history. Old decisions keep the version they were made under.

---

## 4. Trusting the reading

| Signal | Digital PDF | Scan or photo |
|---|---|---|
| Quoted words found in the PDF's own text | Main check | Not possible |
| Two independent readings agree on the critical fields | | Main check |
| Sums add up | Yes | Yes |
| Claude's own confidence | Never used | Never used |

Amounts come back as printed ("1,20,360.00") and code converts them. Hidden or visible instructions in a file can't approve anything: Claude has no tools, sees none of our records and only fills in fields, and the rules never read that text as an order. That is the real protection. On top of it, `lib/reading/quality.ts` searches a digital PDF for a short list of common wordings and for account numbers that weren't read, and both stop the invoice for a person. Other wordings pass without a question, and a scan has no text to search.

---

## 5. Code map

| Folder | What it does |
|---|---|
| `lib/types.ts` | The shared vocabulary |
| `lib/rules/` | One small file per rule, plus `index.ts` with `evaluate(facts)`. Pure functions: no database, no clock, no AI |
| `lib/reading/` | Claude's reading: schema, prompt, converting printed text to values, quality checks. `test-reader.ts` stands in for Claude in tests on a developer's machine, never on Vercel |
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
ROLES_FOR: Record<ActionType, Role[] | "anyone">  // two entries = two different people, in that order. A small price rise needs only the first
personFor(role: Role): Person

// lib/rules/index.ts
evaluate(facts: Facts): Decision
// lib/rules/catalog.ts
RULES: { id, name, sentence, ifNot, role }[]      // used by the "How it works" screen
HEADLINE_ORDER: RuleId[]

// lib/reading/index.ts
readInvoice(file: { bytes: Uint8Array; mime: Mime; info: FileInfo }, opts?: { onProgress?: (text: string) => void }): Promise<ReadResult>
inspectFile(bytes, mime): Promise<FileInfo>       // { pages, text, isScan }. PDFs open in a thread, see section 7
readPolicy(text: string, live: Limits): Promise<{ draft: PolicyDraft; usage: AiUsage }>  // starts from today's limits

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

### The starting queue

A new visitor doesn't see an empty screen. The nine invoices above are already in the queue: NOS-360 needs review, SBP-801 to 803, CFS/083, NOS-355 and SBP-774 are held, INV 1987 is blocked, and DF/2612 is approved.

- `lib/service/starting-queue.ts` runs the real rules on them, once per server and day, and `lib/db/starting-queue.ts` copies the result into each new workspace with one statement per table. A test runs every example for real and checks that the stored rows are the same.
- What Claude read, how long it took and what it cost come from `lib/demo/saved-readings.json`: real readings, found by the fingerprint of the file. The timeline says that a saved reading was used. An invoice without a saved reading is left out, never made up.
- They belong to their example, so starting that example replaces them. "Reset demo" brings them back.

---

## 7. Database

Plain Postgres. Every table is keyed by `workspace_id`. A visitor's workspace is a private copy of the demo data, found through a random id in an http-only cookie. Every query filters by it.

| Table | Holds |
|---|---|
| `workspaces` | id, kind (visitor, test), spending pool, created_at, last_used_at |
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

**Changing a table.** `lib/db/schema.ts` holds numbered steps. A step that has run in production is never edited: a change is a new step at the end, and it must be safe while the earlier version of the app still runs. The first call after a deployment runs the missing steps, one server at a time.

**Cleaning up.** A workspace that nobody has used for 7 days is deleted with its files. If the visitor only had a look and did nothing, it goes after 1 day. This happens whenever a new workspace is made, so the database can't grow without being cleaned.

**One visitor can't stop the demo for the others.**

- A PDF is opened in a thread of its own (`lib/reading/pdf-worker.mjs`) and stopped after 8 seconds. A file of 3 KB can hold drawings inside drawings that would take hours, and a timer can't interrupt that kind of work. `next.config.ts` tells the build to ship this file.
- `/api/session` never makes a workspace. Other requests make at most 300 new ones an hour for the whole site. Private links always work.
- A visitor keeps at most 20 files of their own. A file that couldn't be read now, because a budget is used up, is refused before it is stored.
- Everything one visitor sends is stored one after the other (`lockWorkspace`), so starting an example twice at once leaves one copy.
- No other website may show ours in a frame (`next.config.ts`).

**Approve exactly once.** Each evaluation runs in one transaction that first locks the supplier row and the order row. Two invoices racing for the last of an order can't both win: the second waits, sees the new balance and is held. The unique key on `approvals` is the second lock.

---

## 8. Spending

| Pool | Limit | Who |
|---|---|---|
| `reviewer` | $11 | Zamp's private link |
| `owner` | $2.50 | Rehearsals |
| `testing` | $4.50 | Tests |
| `public` | $2 | Everyone else. Each visitor gets 15 readings and $0.30, counting what is set aside |

Before each AI call the app reserves the most it could cost. If the pool can't cover it, the call isn't made. Examples then use a saved reading, clearly labelled, and so does the unchanged sample policy (`lib/demo/saved-policy.json`, `aiSource: "saved"`). Uploads say that live reading is paused.

---

## 9. Deliberately not covered

TDS, advances, reverse charge, GSTR-2B matching, posting credit notes to a ledger, e-invoice QR checks, foreign currency, real email intake, real logins. The screens say so.

---

## 10. Figures and month-end

Every figure is worked out from the rows on the same screen. Sample history is never counted.

| Figure | Meaning |
|---|---|
| Needs a person | Held and needs review. A blocked invoice isn't counted: a duplicate can't be approved, whoever answers |
| Amount held | Invoices that are held, split by their main problem |
| Approved without help | Approved by its first check. If anyone had to do something first, such as recording a delivery or answering a question on another invoice, the list says so: "Approved after Ravi recorded the delivery" |
| Needed a person | Invoices that were ever stopped with a question. Their answers are counted too: two where two people must agree. Both only go up, so the time saved can't rise because people did work |
| Time saved | Minutes by hand, less 3 minutes that stay with a person on every invoice (payments, supplier calls) and 2 minutes for each answer. All are assumptions, named in `lib/time-saved.ts` |
| Duplicates stopped | Blocked or rejected, with R6 or R6s as the main problem |
| Time to decision | From arrival to the first decision. The typical time is the median |

**Month-end** is a draft journal for finance to review. AP Clerk books nothing.

- One row for each order line with goods accepted, or month of work confirmed, that isn't on an approved invoice. Quantity times the price on the order, before tax.
- For the first 10 days of a month, the draft is for the month just ended. Only receipts dated by its last day, and work done by that month, are counted.
- Each row suggests: debit an expense, inventory or equipment account (`lib/demo/accounts.ts`), credit "Goods received, not invoiced" for goods or "Accrued expenses" for services. Total debits equal total credits.
- Skip the goods lines if your ledger already books each receipt.
- It is dated the last day of the month and should be reversed on the first day of the next one, or the cost would be counted twice when the invoice is approved.
- Each row carries its calculation, the receipts or the person behind it, and why the invoice isn't approved yet.
