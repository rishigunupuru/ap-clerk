# The reading test, so anyone can repeat it

| File | What it is |
|---|---|
| `invoices.json` | The true values of the 84 invoices we chose. They are computer-made |
| `readings/` | What Claude read on 31 December 2026: 84 files, one per invoice, with the model, tokens, cost and time. The app has already turned the printed words into dates and amounts, and the printed words are kept beside them |

**Score them again.** This needs no Claude key and costs nothing:

```bash
npx tsx scripts/score-reading.ts data/reading-test/invoices.json data/reading-test/readings
```

It prints `77 of 84 with every field right, 0 mistakes missed` and writes `data/scores.json`, which the Accuracy page shows.

**Settings.** First reading: `claude-haiku-5-5`. Second reading: `claude-sonnet-5-6`. Both use the instructions in `lib/reading/prompt.ts`. A new reading can differ a little from these, because an AI doesn't give the same answer every time.

**The pictures** aren't copied here. They are in the public set [Divya52/indian-gst-invoices](https://huggingface.co/datasets/Divya52/indian-gst-invoices) (CC BY 4.0), under the `file_name` of each invoice.

**The other half of the page,** our own 48 cases, needs a local Postgres:

```bash
TEST_READER=1 DATABASE_URL=postgres://clerk:clerk@localhost:5432/clerk npx tsx scripts/score-decisions.ts
```
