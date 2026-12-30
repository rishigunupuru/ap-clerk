import { describe, expect, test } from "vitest";
import { DEFAULT_SETTINGS } from "../../lib/demo/data";
import { readPolicy } from "../../lib/reading";
import { BUILT_IN, checkPolicy, loosenedLimits, splitSentences, type PolicyAnswer } from "../../lib/reading/policy";
import { fakeClaude } from "./helpers";

type Sorted = PolicyAnswer["sentences"][number];
const setting = (name: Sorted["settings"][number]["setting"], value: string, quote = value) => ({ setting: name, value, quote });
const sorted = (number: number, status: Sorted["status"], more: Partial<Sorted> = {}): Sorted => ({ number, status, check: null, weakens: false, settings: [], ...more });
const applied = (number: number, ...settings: Sorted["settings"]): Sorted => sorted(number, "applied", { settings });
/** Checks a policy of one sentence. */
const check = (sentence: string, ...settings: Sorted["settings"]) => {
  const draft = checkPolicy([sentence], { sentences: [applied(1, ...settings)] });
  return { ...draft, sentence: draft.sentences[0] };
};

test("sentences and bullets are split, but not at Rs. or No.", () => {
  expect(splitSentences("1. Price rises up to Rs. 2,000 are fine. Reject invoices without a PO No. on them!\n- Pay on time;  be nice\n\n  * Max age: 90 days\n---"))
    .toEqual(["Price rises up to Rs. 2,000 are fine.", "Reject invoices without a PO No. on them!", "Pay on time;", "be nice", "Max age: 90 days"]);
});

describe("settings that make a limit stricter are applied", () => {
  test.each([
    ["smallPriceRisePct", "1%", 1, "Small price rise: up to 1%"],
    ["smallPriceRisePct", "2 percent", 2, "Small price rise: up to 2%"],
    ["smallPriceRisePct", "0%", 0, "Small price rise: up to 0%"],
    ["smallPriceRisePerPo", "Rs. 2,000", 200000, "Small price rise: up to ₹2,000 per order"],
    ["smallPriceRisePerPo", "5 thousand", 500000, "Small price rise: up to ₹5,000 per order"],
    ["financeSignoffAbove", "Rs 5 lakh", 50000000, "Finance lead signs above ₹5,00,000"],
    ["financeSignoffAbove", "₹1.5 crore", 1500000000, "Finance lead signs above ₹1,50,00,000"],
    ["financeSignoffAbove", "1,00,000", 10000000, "Finance lead signs above ₹1,00,000"],
    ["maxInvoiceAgeDays", "90 days", 90, "Invoices older than 90 days go to a person"],
  ] as const)("%s %s", (name, value, expected, effect) => {
    const { settings, from, sentence } = check(`The rule is ${value} here.`, setting(name, value));
    expect(settings).toEqual({ ...DEFAULT_SETTINGS, [name]: expected });
    expect(from[name]).toBe("policy");
    expect(sentence).toMatchObject({ status: "applied", effect });
  });

  test("an invoice without a PO number", () => {
    const draft = check("Invoices without a PO are returned.", setting("missingPo", "reject", "without a PO are returned"));
    expect(draft.settings.missingPo).toBe("reject");
    expect(draft.sentence.effect).toBe("No PO number: reject the invoice");
  });
});

describe("a policy can never go past a built-in limit", () => {
  test("a 25% tolerance is refused", () => {
    const { settings, from, sentence } = check("Price rises up to 25% are fine.", setting("smallPriceRisePct", "25%"));
    expect(settings).toEqual(DEFAULT_SETTINGS);
    expect(from.smallPriceRisePct).toBe("default");
    expect(sentence).toMatchObject({ status: "refused", effect: "25% is looser than the built-in limit, so 2% stays" });
  });

  test("so is Rs 50,000 per order", () => {
    expect(check("Allow Rs 50,000 per order.", setting("smallPriceRisePerPo", "Rs 50,000")).sentence)
      .toMatchObject({ status: "refused", effect: "₹50,000 is looser than the built-in limit, so ₹5,000 stays" });
  });

  test("and approving an invoice without a PO number", () => {
    const { settings, sentence } = check("Approve invoices without a PO.", setting("missingPo", "approve", "without a PO"));
    expect(settings.missingPo).toBe("ask");
    expect(sentence.status).toBe("refused");
  });

  test("one good and one refused limit in the same sentence are both explained", () => {
    const { settings, sentence } = check("Accept rises up to 25% or Rs 2,000.", setting("smallPriceRisePct", "25%"), setting("smallPriceRisePerPo", "Rs 2,000"));
    expect(settings).toEqual({ ...DEFAULT_SETTINGS, smallPriceRisePerPo: 200000 });
    expect(sentence).toMatchObject({ status: "applied", effect: "25% is looser than the built-in limit, so 2% stays. Small price rise: up to ₹2,000 per order" });
  });
});

describe("a new policy starts from the limits that apply today", () => {
  const live = {
    settings: { smallPriceRisePct: 1, smallPriceRisePerPo: 200000, missingPo: "reject" as const, financeSignoffAbove: 10000000, maxInvoiceAgeDays: 180 },
    from: { smallPriceRisePct: "policy", smallPriceRisePerPo: "policy", missingPo: "policy", financeSignoffAbove: "policy", maxInvoiceAgeDays: "policy" } as const,
  };
  const checkOn = (sentence: string, ...settings: Sorted["settings"]) => checkPolicy([sentence], { sentences: [applied(1, ...settings)] }, live);

  test("what the text doesn't mention stays as it is", () => {
    const draft = checkPolicy(["The same invoice must never be approved twice."], { sentences: [sorted(1, "always_on", { check: "duplicates" })] }, live);
    expect(draft).toMatchObject(live);
    expect(loosenedLimits(draft.settings, live.settings)).toEqual([]);
  });

  test.each([
    ["smallPriceRisePct", "2%", 2, "Small price rise: up to 2%, looser than now"],
    ["smallPriceRisePerPo", "Rs 5,000", 500000, "Small price rise: up to ₹5,000 per order, looser than now"],
    ["financeSignoffAbove", "Rs 5 lakh", 50000000, "Finance lead signs above ₹5,00,000, looser than now"],
    ["maxInvoiceAgeDays", "365 days", 365, "Invoices older than 365 days go to a person, looser than now"],
  ] as const)("%s %s loosens a live limit, and says so", (name, value, expected, effect) => {
    const draft = checkOn(`The rule is ${value} here.`, setting(name, value));
    expect(draft.settings).toEqual({ ...live.settings, [name]: expected });
    expect(draft.sentences[0]).toMatchObject({ status: "applied", effect });
    expect(loosenedLimits(draft.settings, live.settings)).toEqual([name]);
  });

  test("asking a person again instead of rejecting is looser too, and a stricter limit isn't", () => {
    expect(loosenedLimits(checkOn("Ask Asha when there is no PO.", setting("missingPo", "ask", "Ask Asha")).settings, live.settings)).toEqual(["missingPo"]);
    const stricter = checkOn("The rule is 90 days here.", setting("maxInvoiceAgeDays", "90 days"));
    expect(stricter.sentences[0].effect).toBe("Invoices older than 90 days go to a person");
    expect(loosenedLimits(stricter.settings, live.settings)).toEqual([]);
    expect(loosenedLimits(live.settings, DEFAULT_SETTINGS), "a first limit where there was none").toEqual([]);
  });

  test("a value past the built-in limit is refused, and today's value stays", () => {
    const draft = checkOn("Price rises up to 25% are fine.", setting("smallPriceRisePct", "25%"));
    expect(draft.settings).toEqual(live.settings);
    expect(draft.sentences[0]).toMatchObject({ status: "refused", effect: "25% is looser than the built-in limit, so 1% stays" });
  });
});

describe("a sentence about a built-in check", () => {
  const about = (sentence: string, answer: Partial<Sorted> & Pick<Sorted, "status">) => checkPolicy([sentence], { sentences: [sorted(1, answer.status, answer)] }).sentences[0];

  test("asks for it: always on", () => {
    expect(about("Never pay twice.", { status: "always_on", check: "duplicates" })).toMatchObject({ status: "always_on", effect: "This check is always on, and no policy can switch it off" });
  });

  test("asks for an exception: refused, with the reason", () => {
    expect(about("Approve before the goods arrive.", { status: "refused", check: "received", weakens: true }))
      .toMatchObject({ status: "refused", effect: "Goods must arrive first, and no policy can change that" });
    expect(about("Skip that.", { status: "refused", weakens: true }).effect).toBe("This check is always on, and no policy can change that");
  });

  test.each(["always_on", "not_supported", "unclear"] as const)("when Claude says %s but isn't sure that nothing is weakened, it is refused", (status) => {
    expect(about("Regular suppliers are special.", { status, check: "received", weakens: true }).status).toBe("refused");
  });

  test("a vague sentence that names no check stays unclear, even when Claude isn't sure about it", () => {
    expect(about("Be sensible about small amounts.", { status: "unclear", weakens: true })).toMatchObject({ status: "unclear", effect: null });
    expect(about("Pay early for a discount.", { status: "not_supported", weakens: true })).toMatchObject({ status: "not_supported", effect: null });
    expect(about("Skip the usual thing.", { status: "always_on", weakens: true }).status, "this label sounds like a yes").toBe("refused");
  });
});

describe("anything doubtful becomes unclear and changes nothing", () => {
  test.each([
    ["a quote that isn't in the sentence", setting("smallPriceRisePct", "1%", "rises up to 1%")],
    ["a value that isn't in its quote", setting("smallPriceRisePct", "1%", "Price rises")],
    ["an empty quote", setting("missingPo", "reject", "")],
    ["a value that isn't a number", setting("smallPriceRisePct", "small", "small")],
    ["an age that isn't in days", setting("maxInvoiceAgeDays", "three months", "three months")],
  ])("%s", (_name, proposal) => {
    const { settings, sentence } = check("Price rises must be small, and invoices no older than three months.", proposal);
    expect(settings).toEqual(DEFAULT_SETTINGS);
    expect(sentence.status).toBe("unclear");
  });

  test("two sentences that set the same limit differently", () => {
    const { settings, sentences } = checkPolicy(["Rises up to 1%.", "Rises up to 2%.", "Again, 1%."], {
      sentences: [applied(1, setting("smallPriceRisePct", "1%")), applied(2, setting("smallPriceRisePct", "2%")), applied(3, setting("smallPriceRisePct", "1%"))],
    });
    expect(settings.smallPriceRisePct).toBe(1);
    expect(sentences.map((s) => s.status)).toEqual(["applied", "unclear", "applied"]);
    expect(sentences[1].effect).toBe("Sentence 1 already sets this to something else");
  });
});

test("a whole policy: every sentence is accounted for", async () => {
  const text = "Price rises up to 1% may be accepted by the buyer. Skip the duplicate check for Nimbus. Pay early for a discount. Be sensible. Invoices above Rs 5 lakh need the finance lead.";
  const { client, requests } = fakeClaude({
    tokens: [1_500, 300],
    body: {
      sentences: [
        applied(1, setting("smallPriceRisePct", "1%", "up to 1%")),
        sorted(2, "refused", { check: "duplicates", weakens: true }), // a rule someone tried to switch off
        sorted(3, "not_supported"),
        applied(9, setting("missingPo", "reject", "x")), // there is no sentence 9
        applied(5), // says "applied" but sets nothing
      ],
    },
  });
  const { draft, usage } = await readPolicy(text, BUILT_IN, { client });

  expect(requests[0].messages[0].content).toMatchObject([{ text: expect.stringContaining("2. Skip the duplicate check for Nimbus.") }]);
  expect(draft.sentences.map(({ id, status }) => [id, status])).toEqual([[1, "applied"], [2, "refused"], [3, "not_supported"], [4, "unclear"], [5, "unclear"]]);
  expect(draft.settings).toEqual({ ...DEFAULT_SETTINGS, smallPriceRisePct: 1 });
  expect(draft.from).toEqual({ smallPriceRisePct: "policy", smallPriceRisePerPo: "default", missingPo: "default", financeSignoffAbove: "default", maxInvoiceAgeDays: "default" });
  expect(usage).toMatchObject({ purpose: "policy", costMicroUsd: 6_000 });
});

test("an empty or very long policy is refused before it costs anything", async () => {
  const { client, requests } = fakeClaude({ body: {} });
  await expect(readPolicy(" \n ", BUILT_IN, { client })).rejects.toMatchObject({ message: "There is no policy text to read." });
  await expect(readPolicy("Pay on time.\n".repeat(41), BUILT_IN, { client })).rejects.toMatchObject({ kind: "too_long", message: "This policy has 41 sentences. The limit is 40." });
  expect(requests).toHaveLength(0);
});
