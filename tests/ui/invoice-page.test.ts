/** The parts of the invoice page that work something out: words to mark on a PDF, how values were confirmed, and headlines. */
import { readFile } from "node:fs/promises";
import { extractTextItems } from "unpdf";
import { expect, test } from "vitest";
import { asHeadline, questionText, questionTitle, who } from "../../components/question/words";
import { typedPart } from "../../components/question/typed-part";
import { fieldRows } from "../../components/run/field-rows";
import { findWords } from "../../lib/client/find-words";
import { midSentence } from "../../lib/client/format";
import { specToQuality, specToReading } from "../../lib/demo/invoice-spec";
import { SPECS } from "../../lib/demo/specs";
import type { RunDetail } from "../../lib/views";

/** A page with one word per place, from left to right. */
const line = (...texts: string[]) => texts.map((text, i) => ({ text, left: i / 10, right: (i + 1) / 10, top: 0.5, bottom: 0.52 }));

test("quoted words are found even when the PDF stores them in several pieces", () => {
  const page = line("PO number", " ", "PO-2005", "Total", "Rs. 1,00,800.00");
  expect(findWords(page, "PO number PO-2005")).toMatchObject({ left: 0, right: 0.3 });
  expect(findWords(page, "Total Rs. 1,00,800.00")).toMatchObject({ left: 0.3, right: 0.5 });
});

test("when label and value are far apart, the value is marked. Words that aren't there mark nothing", () => {
  const page = line("Taxable value", "CGST 9%", "96,000.00");
  expect(findWords(page, "Taxable value 96,000.00")).toMatchObject({ left: 0.2 });
  expect(findWords(page, "Grand total 97,000.00")).toBeNull();
  expect(findWords(page, "")).toBeNull();
});

test("every value on a sample PDF can be marked on its page", async () => {
  const { items: [items] } = await extractTextItems(new Uint8Array(await readFile("public/samples/SBP-774.pdf")));
  const words = items.map(({ str, x, y, width, height }) => ({ text: str, left: x, right: x + width, top: y, bottom: y + height }));
  for (const { key, value, words: quote } of fieldRows(runOf("bank"))) {
    if (value !== null) expect(findWords(words, quote!), key).not.toBeNull();
  }
});

/** Only the parts of an invoice that these functions read. */
function runOf(spec: string, changes: Partial<RunDetail> = {}): RunDetail {
  return { reading: specToReading(SPECS[spec]), quality: specToQuality(SPECS[spec]), timeline: [], suggestedOrders: [], firstApproval: null, sentence: "", decision: null, ...changes } as unknown as RunDetail;
}
const proofs = (run: RunDetail) => Object.fromEntries(fieldRows(run).map(({ key, proof }) => [key, proof.text]));

test("a value counts as confirmed only when code really compared it", () => {
  expect(proofs(runOf("bank"))).toMatchObject({ total: "Found", bankAccount: "Found", supplierName: "Not compared", ifsc: "Not compared" });
  expect(proofs(runOf("messy"))).toMatchObject({ total: "Agree", poNumber: "Agree", igst: "Not compared" });
});

test("doubts and corrections are shown instead of a tick", () => {
  const scan = runOf("messy");
  const quality = { ...scan.quality!, disagreements: [{ field: "total" as const, first: "₹89,680", second: "₹89,630" }] };
  expect(proofs({ ...scan, quality }).total).toBe("Differ: ₹89,680 and ₹89,630");

  const timeline = [{ id: "1", at: "", whoKind: "person" as const, who: "Asha, AP reviewer", text: "Corrected the total to 89,680." }];
  expect(proofs({ ...scan, timeline }).total).toBe("Typed by Asha");
});

test("headlines are short, and the question under them doesn't repeat the reason", () => {
  const question = { rule: "R9", role: "receiver", personId: "ravi", text: "100 billed, 80 received. Has the rest arrived?", choices: [] };
  const run = runOf("short", { sentence: "100 billed, 80 received.", decision: { question, checks: [] } as unknown as RunDetail["decision"] });
  expect(questionTitle(run)).toBe("100 billed, 80 received");
  expect(questionText(run)).toBe("Has the rest arrived?");
  expect(asHeadline("One. Two.")).toBe("One. Two.");
  expect([midSentence("PO number"), midSentence("Bank account")]).toEqual(["PO number", "bank account"]);
  expect([who({ name: "Farhan", title: "Finance lead" }), who({ name: "Asha", title: "AP reviewer" })]).toEqual(["Farhan, finance lead", "Asha, AP reviewer"]);
});

test("an answer asks for typing only when something is missing", () => {
  const base = { label: "", tone: "plain" as const, needsReason: false };
  expect(typedPart({ ...base, action: { type: "confirm_po", poNumber: "PO-2011" } })).toBeNull();
  expect(typedPart({ ...base, action: { type: "correct_field", field: "total", value: "" } })!.fill("1,00,800")).toEqual({ type: "correct_field", field: "total", value: "1,00,800" });
  expect(typedPart({ ...base, needsReason: true, action: { type: "bank_misprint" } })!.fill("Called them.")).toEqual({ type: "bank_misprint", reason: "Called them." });
});
