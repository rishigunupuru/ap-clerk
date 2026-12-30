/**
 * Plays every test case through the real rules and a real database, and writes the decisions half of data/scores.json.
 * Claude is replaced by the true values of our own invoices, so this measures the rules and nothing else.
 * Usage: TEST_READER=1 DATABASE_URL=postgres://clerk:clerk@localhost:5432/clerk npx tsx scripts/score-decisions.ts
 */
import type { DecisionScores } from "../lib/client/scores";
import { ensureSchema } from "../lib/db/schema";
import { SCENARIOS } from "../lib/demo/scenarios";
import { isRight, replay } from "../tests/support/replay";
import { saveScores } from "./save-scores";

async function main() {
  await ensureSchema();
  const cases: DecisionScores["cases"] = [];
  for (const scenario of SCENARIOS) {
    const findings = await replay(scenario);
    cases.push({
      id: scenario.id,
      title: scenario.title,
      results: findings.map((one) => ({ invoice: one.invoice, expected: one.expected.outcome, got: one.got.outcome, right: isRight(one) })),
    });
  }
  saveScores({ decisions: { cases } });
  const results = cases.flatMap((one) => one.results);
  console.log(`${results.filter((one) => one.right).length} of ${results.length} results right in ${cases.length} cases`);
}

// The database connection would keep the script open, so it ends itself.
main().then(() => process.exit(0), (error) => { console.error(error); process.exit(1); });
