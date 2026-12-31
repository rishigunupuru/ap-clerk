/** The scenarios are only useful if they are complete and refer to things that exist. */
import { describe, expect, it } from "vitest";
import { COMPANY, DEFAULT_SETTINGS, PEOPLE, PURCHASE_ORDERS, VENDORS } from "@/lib/demo/data";
import { EXAMPLES, SAMPLE_TO_UPLOAD } from "@/lib/demo/examples";
import { SCENARIOS, SCENARIO_TODAY, type Step } from "@/lib/demo/scenarios";
import { SPECS } from "@/lib/demo/specs";
import { ROLES_FOR } from "@/lib/people";
import { isValidGstin } from "@/lib/text";

const specsIn = (step: Step) => (step.do === "submit" ? [step.spec] : step.do === "race" ? step.specs : []);
const orderFor = (number: string) => PURCHASE_ORDERS.find((po) => po.number === number);

it("covers every example and every listed case once", () => {
  const range = (letter: string, last: number) => Array.from({ length: last }, (_, i) => `${letter}${i + 1}`);
  const listed = [...EXAMPLES.map((example) => example.key), ...range("H", 22).filter((id) => id !== "H16"), "H20b", ...range("N", 12), ...range("F", 7)];
  expect(SCENARIOS.map((scenario) => scenario.id).sort()).toEqual(listed.sort());
});

it("uses every sample invoice", () => {
  const used = new Set(SCENARIOS.flatMap((scenario) => scenario.steps.flatMap(specsIn)));
  // The sample to upload isn't a scenario. tests/service/examples.test.ts sends it in.
  expect([...used, SAMPLE_TO_UPLOAD.specKey].sort()).toEqual(Object.keys(SPECS).sort());
});

describe.each(Object.entries(SPECS))("invoice %s", (key, spec) => {
  it("comes from a supplier we know, for one of its open orders", () => {
    const vendor = VENDORS.find((v) => v.name === spec.supplier.name);
    expect(vendor).toBeDefined();
    if (spec.poNumber) expect(orderFor(spec.poNumber)).toMatchObject({ vendorCode: vendor!.code, status: "open" });
    expect(spec.supplier.gstin === vendor!.gstin).toBe(key !== "H2");
    expect(isValidGstin(spec.supplier.gstin)).toBe(key !== "H2");
    expect(isValidGstin(spec.buyer.gstin)).toBe(true);
    expect(spec.buyer.name === COMPANY.name).toBe(key !== "H19");
  });

  it("isn't dated in the future", () => {
    expect(spec.date <= SCENARIO_TODAY).toBe(true);
  });
});

describe.each(SCENARIOS)("$id: $title", ({ steps }) => {
  it("refers only to invoices already sent, real orders and people allowed to act", () => {
    const sent = new Set<string>();
    for (const step of steps) {
      if (step.do === "submit") sent.add(step.as ?? step.spec);
      if (step.do === "race") step.specs.forEach((spec) => sent.add(spec));
      if (step.do === "act") {
        expect(sent).toContain(step.invoice);
        const roles = ROLES_FOR[step.action.type];
        const person = PEOPLE.find((p) => p.id === step.by)!;
        if (roles !== "anyone") expect(roles).toContain(person.role);
        if (step.action.type === "replace_earlier") expect(sent).toContain(step.action.runId);
        if (step.action.type === "confirm_po") expect(orderFor(step.action.poNumber)).toBeDefined();
      }
      if (step.do === "deliver") {
        const order = orderFor(step.delivery.poNumber)!;
        for (const line of step.delivery.lines) expect(order.lines.map((l) => l.lineNo)).toContain(line.lineNo);
      }
      if (step.do === "seed") expect(orderFor(step.confirmation.poNumber)?.kind).toBe("service");
      if (step.do === "settings") for (const name of Object.keys(step.change)) expect(DEFAULT_SETTINGS).toHaveProperty(name);
      if ("expect" in step) for (const name of Object.keys(step.expect)) expect(sent).toContain(name);
    }
  });
});
