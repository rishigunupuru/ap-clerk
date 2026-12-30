/** Every scenario, played through the real services on a real database. Only Claude is replaced, by the true values. */
import { expect, it } from "vitest";
import { SCENARIOS } from "@/lib/demo/scenarios";
import { isRight, replay } from "../support/replay";
import { setUpServiceDatabase, setUpTestReader } from "../support/setup";

setUpServiceDatabase("scenarios");
setUpTestReader();

it.each(SCENARIOS)("$id: $title", async (scenario) => {
  const findings = await replay(scenario);
  expect(findings.filter((finding) => !isRight(finding))).toEqual([]);
  const expected = scenario.steps.flatMap((step) => ("expect" in step ? Object.keys(step.expect) : step.do === "race" ? step.specs : []));
  expect(findings).toHaveLength(expected.length);
});
