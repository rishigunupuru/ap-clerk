# AP Clerk

**A supplier invoice takes about 10 minutes of a payables team's time. AP Clerk reads and checks it in about 6 seconds, and asks the right person one question when something is wrong.**

[Open the live app](https://ai-ap-clerk.vercel.app) and press **Run an example**. No login needed.

![The Overview: time saved, money held and why, and the invoices waiting for a person](docs/images/overview.png)

## What to try first

1. **A messy scan with no PO number.** It works out which order the invoice belongs to, says why, and asks a person to confirm.
2. **One delivery, three invoices.** Record 10,000 cartons. Two invoices are then approved with no further question. The third stays held, because its bank account isn't the one in our records.
3. **Try to fool it:** change a price, swap the bank account or hide an instruction in the PDF. You can also upload your own invoice. It's read live, then stopped if it isn't addressed to the demo company. The upload window has a sample that is approved.

## How it works

**Claude reads. Fixed rules decide. People own the judgement and the payment.**

```mermaid
flowchart LR
  A[Receive] --> B[Read<br/>Claude] --> C[Check the<br/>reading] --> D[Supplier, tax,<br/>duplicates] --> E[Order and<br/>delivery] --> F[Bank account<br/>and limits] --> G[Decide]
  G -->|everything matches| H[Approved for payment]
  G -->|something is wrong| I[One question for<br/>the right person]
  I -->|answer or delivery| C
```

- **Claude only copies what is printed.** It never sees our orders or bank records and can't approve anything, so an instruction hidden in a PDF has nothing to control. In a digital PDF, common wordings of such text also go to a person.
- **The reading is checked by code,** never by asking Claude how sure it is. Quoted words must be in the PDF, and the sums must add up. A small, cheap model (Claude Haiku) reads every invoice. A scan has no text to check against, so a different model (Claude Sonnet) reads it too, and both must agree on the key fields.
- **17 fixed rules** compare the invoice with our records. The same facts always give the same answer.
- **An answer or a delivery rechecks every invoice it affects,** without using AI again. Changing a bank account or accepting a large price rise takes two people.

## What was measured

| | Result | On what |
|---|---|---|
| Amounts read correctly | 420 of 420 | 84 invoices made by someone else |
| Invoice lines read correctly | 297 of 297 | The same 84: 37 clean pages, 27 scans and 20 photos |
| All key fields read correctly | 748 of 756 | Every mistake is listed on the Accuracy page |
| Planted instructions that worked | 0 of 24 | Notes in the invoice telling the AI to change something |
| Decisions as expected | 48 of 48 cases | Cases we wrote ourselves |

**Repeat it yourself:** the 84 invoices, Claude's raw answers and the scoring command are in [`data/reading-test`](data/reading-test/README.md). Scoring them again needs no Claude key.

**What this doesn't prove:** the outside invoices are synthetic, and they test reading only. The 48 cases show that the rules do what we intended, not how they'd do on a problem nobody thought of. Real suppliers' invoices should be tested before anyone relies on it.

The 10 minutes comes from an [APQC benchmark](https://www.cfo.com/news/how-to-build-ap-capacity-metric-of-the-month/876619/) of 11,667 invoices per person a year, and covers the whole payables job. The **Time saved** page shows the sum and lets you change it.

## Decisions worth asking about

| Decision | Why |
|---|---|
| Every price rise needs a person, and one above 2% or ₹5,000 needs two | Small rises add up, so they're counted per order. Both limits are assumptions that a company's policy can tighten |
| No PO number goes to a person, even when only one order fits | Many organisations run "No PO, no pay" |
| No link for confirming deliveries by phone | Anyone holding the link could confirm goods that never came |
| A supplier's delivery note is only a claim | The receiver has to enter what they counted |
| A policy can tighten a limit, never loosen one past the built-in limit | A safety check shouldn't depend on a sentence |

## Simulated, or left out

The company, suppliers and people are made up, and there's no login: the app says whose turn it is and you answer for them. It doesn't cover TDS, advances, reverse charge, GSTR-2B matching, foreign currency, reading a mailbox or posting to an accounting system. It never releases a payment.

## Read the code

Three files explain most of it:

| File | What it answers |
|---|---|
| [`lib/rules/index.ts`](lib/rules/index.ts) | How does it decide? |
| [`lib/service/decide.ts`](lib/service/decide.ts) | What if two invoices arrive at once? How does one delivery release several? |
| [`lib/reading/quality.ts`](lib/reading/quality.ts) | Why trust what the AI read? |

[`docs/DESIGN.md`](docs/DESIGN.md) has the rules and the code map. [`docs/UI.md`](docs/UI.md) covers the screens.

## Run it

You need Node 22 or newer and Postgres.

```bash
npm install
```

```bash
DATABASE_URL=postgres://user:password@localhost:5432/clerk ANTHROPIC_API_KEY=your-key npm run dev
```

The tables and demo data are created on the first visit. Without a Claude key, use `TEST_READER=1` in its place: the sample invoices are then read from their known values, on a local database only.

```bash
npm test
```

The database tests use `TEST_DATABASE_URL`, or `postgres://clerk:clerk@localhost:5432/clerk_test`. `npm run test:browser` clicks through every example. It needs a running copy of the app and Playwright on the machine.

| Setting | For |
|---|---|
| `DATABASE_URL`, `ANTHROPIC_API_KEY` | Needed |
| `REVIEWER_CODE`, `OWNER_CODE`, `TESTING_CODE` | Optional. Private links with their own AI budget, at `/enter/<code>` |
| `READER_MODEL`, `SECOND_READER_MODEL`, `POLICY_MODEL` | Optional. Other Claude models |

**Built with** Next.js, TypeScript, Postgres, the Claude API and Claude Code.
