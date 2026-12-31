# AP Clerk

**An assistant that checks a company's supplier bills before anyone pays them.**

*AP* is short for *accounts payable*, the team that pays a company's suppliers. A *clerk* is the person in that team who checks each bill. This app does the checking, and asks a person when something is wrong.

[**Open the live app**](https://ai-ap-clerk.vercel.app) and press **Run an example**. No login needed.

![The first screen: time saved, money on hold and why, and the invoices waiting for a person](docs/images/overview.png)

## The problem

A supplier sends a bill for 100 chairs. Only 80 arrived. If nobody notices, the company pays for 20 chairs it never got.

To catch that, someone has to compare three things by hand:

| Paper | What it says |
|---|---|
| **Purchase order (PO)** | What the company agreed to buy, and at what price |
| **Delivery record** | What really arrived |
| **Invoice** (the supplier's bill) | What the supplier wants to be paid |

All the work on one invoice takes a payables team about 10 minutes. AP Clerk reads and checks it in about 6 seconds.

## How it works

**The AI reads. Fixed rules decide. People answer the questions and make the payment.** The app never sends money.

```mermaid
flowchart LR
  A[An invoice arrives] --> B[AI reads it] --> C[17 fixed rules<br/>check it]
  C -->|everything matches| D[Approved<br/>for payment]
  C -->|something is wrong| E[One question for<br/>the right person]
  E -->|they answer, or<br/>the goods arrive| C
```

1. **The AI (Claude) only copies what is printed.** It never sees the company's orders or bank records, and it can't approve anything.
2. **Rules in ordinary code make the decision.** Do we know this supplier? Did we order this, at this price? Did it arrive? Have we had this bill before? Is it the right bank account? The same facts always give the same answer.
3. **If something doesn't match, it asks the right person one clear question at a time.** The missing chairs go to the person who receives deliveries. Riskier answers, such as a new bank account, need a second person.
4. **When the answer or the goods arrive, it checks again by itself.** One delivery can clear several waiting invoices.

An invoice ends up **approved**, **held** (something is missing or wrong), **needs review** (a person must confirm something), **blocked** (the same bill came before) or **rejected** (it will not be paid).

## Try it in three minutes

1. **Messy scan, no order number.** A crooked scan that doesn't say which order it belongs to. The app works it out, says why, and asks a person to confirm.
2. **One delivery, three invoices.** Record 10,000 cartons. Two invoices are then approved with no further question. The third stays held, because its bank account isn't the one in the company's records.
3. **Try to fool it.** Raise the price, swap the bank account, or hide an instruction to the AI inside the PDF.

You can also upload an invoice. The upload window has a sample that gets approved. An invoice made out to another company is read, then stopped.

## Does it work? What was measured

| | Result | On what |
|---|---|---|
| Amounts read correctly | 420 of 420 | 84 practice invoices from outside this project, made by a computer |
| Invoice lines read correctly | 297 of 297 | The same 84: 37 clean pages, 27 scans and 20 photos |
| Important details read correctly | 748 of 756 | The same 84. Every mistake is listed on the Accuracy page |
| Times a trick note fooled the AI | 0 of 24 | Notes written in the invoice, telling the AI to change something |
| Decisions as expected | 48 of 48 cases | Cases we wrote ourselves |

**What this doesn't prove.** The 84 invoices aren't from real companies, and they test the reading only. The 48 cases show that the rules do what we meant, not what happens with a problem nobody thought of. It should be tested on a company's own invoices before anyone relies on it.

**Check it yourself.** The right values of all 84 invoices, what the AI read, and the command that counts the score again are in [`data/reading-test`](data/reading-test/README.md), with a link to the pictures.

**Where the 10 minutes comes from.** A [study by the research group APQC](https://www.cfo.com/news/how-to-build-ap-capacity-metric-of-the-month/876619/) says that in a typical company one person handles 11,667 invoices a year. In 2,000 working hours, that is about 10 minutes each. It covers the whole job, not only the checking, so the app always says "up to" for time saved.

## Choices made on purpose

| Choice | Why |
|---|---|
| A person decides every price rise. Above 2% or ₹5,000, two people | Many small rises can become a big one, so the app adds up all the rises on the same order. Both limits are our assumption, and a company can make them stricter |
| An invoice with no order number goes to a person, even when only one order fits | Many companies have a rule: "No PO, no pay" |
| The app doesn't send out a link for confirming a delivery by phone | Anyone holding the link could confirm goods that never came |
| The supplier's delivery note is only a claim | Someone has to type what they really counted |
| A company can write its own rule in plain English. It can make a limit stricter, but never looser than the one built into the app | A safety check shouldn't depend on one sentence |

## What is pretend, and what is missing

The company, its suppliers and its people are made up. There is no login: the app says whose turn it is, and you answer for them.

It doesn't read an email inbox or connect to accounting software. It also doesn't handle foreign money, payments made in advance, or some Indian tax work (TDS, reverse charge and GSTR-2B matching).

---

# For developers

## Why trust what the AI read?

The AI is never asked how sure it is. Code checks its answer instead:

- **Digital PDF:** the key details it copied (number, date, tax number, order number, bank account and totals) must really be in the file. Code also looks for common wordings of a hidden instruction, and sends those to a person.
- **Scan or photo:** there is no text to compare with, so a second, different model reads it too. Both must agree on the key fields. The first model is small and cheap (Claude Haiku), the second is larger (Claude Sonnet).
- **Every invoice:** the sums must add up.

## Read the code

| File | What it answers |
|---|---|
| [`lib/rules/index.ts`](lib/rules/index.ts) | How does it decide? |
| [`lib/service/decide.ts`](lib/service/decide.ts) | What if two invoices arrive at once? How does one delivery clear several? |
| [`lib/reading/quality.ts`](lib/reading/quality.ts) | How is the reading checked? |

[`docs/DESIGN.md`](docs/DESIGN.md) has all 17 rules and the code map. [`docs/UI.md`](docs/UI.md) covers the screens.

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

The database tests use `TEST_DATABASE_URL`, or `postgres://clerk:clerk@localhost:5432/clerk_test`. `npm run test:browser` clicks through every example. It needs Playwright on the machine and a running copy of the app with `TEST_READER=1`. `SITE` says where that copy is, for example `SITE=http://localhost:3000`, and `DATABASE_URL` must be the one it uses.

| Setting | For |
|---|---|
| `DATABASE_URL`, `ANTHROPIC_API_KEY` | Needed |
| `REVIEWER_CODE`, `OWNER_CODE`, `TESTING_CODE` | Optional. Private links with their own AI budget, at `/enter/<code>` |
| `READER_MODEL`, `SECOND_READER_MODEL`, `POLICY_MODEL` | Optional. Other Claude models |

**Built with** Next.js, TypeScript, Postgres, the Claude API and Claude Code.
