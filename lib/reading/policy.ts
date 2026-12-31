/**
 * Turns a policy written in plain English into settings. Claude only sorts the sentences.
 * Code checks every quote and limit. A policy can never go past a built-in limit, and one that loosens a limit that applies today says so.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { DEFAULT_SETTINGS } from "../demo/data";
import { formatRupees, parseAmount } from "../money";
import type { AiUsage, PolicySettings } from "../types";
import type { PolicySentence, PolicyVersionView } from "../views";
import { askClaude } from "./claude";
import { policyModel } from "./cost";
import { ReadError } from "./errors";
import { parsePercent } from "./parse";
import { POLICY_READING } from "./prompt";

export interface PolicyDraft {
  settings: PolicySettings;
  from: PolicyVersionView["from"];
  sentences: PolicySentence[];
}

type SettingName = keyof PolicySettings;

/** The limits that apply today, and where each one came from. */
export type Limits = Pick<PolicyVersionView, "settings" | "from">;
export const BUILT_IN: Limits = {
  settings: DEFAULT_SETTINGS,
  from: { smallPriceRisePct: "default", smallPriceRisePerPo: "default", missingPo: "default", financeSignoffAbove: "default", maxInvoiceAgeDays: "default" },
};

const ALWAYS_ON = "This check is always on";
/** Why an exception to a check is refused. The prompt explains the same checks to Claude. */
const REFUSALS = {
  duplicates: "The same invoice is never approved twice",
  bank_account: "Money only goes to the bank account in our records",
  received: "Goods must arrive first",
  order_value: "An invoice can't go over its order",
  supplier_and_tax: "The supplier, its tax number and the GST are always checked",
  required_fields: "The number, date, supplier and total must be there",
  price_rise: "A price rise always needs a person",
  missing_po: "A missing PO number always needs a person",
  two_people: "Two different people must agree",
};
type BuiltInCheck = keyof typeof REFUSALS;

const policySchema = z.object({
  sentences: z.array(z.object({
    number: z.number().describe("The number in front of the sentence"),
    status: z.enum(["applied", "always_on", "refused", "not_supported", "unclear"]),
    check: z.enum(Object.keys(REFUSALS) as [BuiltInCheck, ...BuiltInCheck[]]).nullable().describe("For always_on and refused: the check it is about"),
    weakens: z.boolean().describe("True when it asks for less than a check that is always on. True when you are not sure"),
    settings: z.array(z.object({
      setting: z.enum(["smallPriceRisePct", "smallPriceRisePerPo", "missingPo", "financeSignoffAbove", "maxInvoiceAgeDays"]),
      value: z.string().describe('As written in the sentence. For missingPo: "ask" or "reject"'),
      quote: z.string().describe("Words copied from the sentence, with the value in them"),
    })),
  })),
});

export type PolicyAnswer = z.infer<typeof policySchema>;
type Proposal = PolicyAnswer["sentences"][number]["settings"][number];

const MAX_SENTENCES = 40;

export async function readPolicy(text: string, live: Limits, { client }: { client?: Anthropic } = {}): Promise<{ draft: PolicyDraft; usage: AiUsage }> {
  const sentences = splitSentences(text);
  if (sentences.length === 0) throw new ReadError("broken", "There is no policy text to read.", false);
  if (sentences.length > MAX_SENTENCES) {
    throw new ReadError("too_long", `This policy has ${sentences.length} sentences. The limit is ${MAX_SENTENCES}.`, false);
  }
  const numbered = sentences.map((sentence, i) => `${i + 1}. ${sentence}`).join("\n");
  const { answer, usage } = await askClaude({
    model: policyModel(),
    purpose: "policy",
    instructions: POLICY_READING,
    content: [{ type: "text", text: numbered }],
    schema: policySchema,
    client,
  });
  return { draft: checkPolicy(sentences, answer, live), usage };
}

/** One entry per sentence or bullet. "Rs. 5,000" and "No. 12" don't end a sentence. */
export function splitSentences(text: string): string[] {
  return text
    .split(/\n+|(?<=[.!?;])(?<!\b(?:Rs|No|Nos|Pvt|Ltd|e\.g|i\.e|etc|approx)\.)\s+(?=\S)/i)
    .map((sentence) => sentence.replace(/^\s*(?:[-*•]|\d{1,2}[.)])\s+/, "").trim())
    .filter((sentence) => /[a-z]/i.test(sentence));
}

/** Goes through our own list of sentences, not Claude's, so one that Claude skipped still shows up as unclear. */
export function checkPolicy(sentences: string[], answer: PolicyAnswer, live: Limits = BUILT_IN): PolicyDraft {
  // What the text doesn't mention stays as it is today.
  const settings: PolicySettings = { ...live.settings };
  const setBy = new Map<SettingName, number>();

  const checked = sentences.map((text, i): PolicySentence => {
    const id = i + 1;
    const sorted = answer.sentences.find((sentence) => sentence.number === id);
    if (!sorted) return { id, text, status: "unclear", effect: null };
    if (sorted.status !== "applied") return { id, text, ...aboutBuiltInCheck(sorted) };

    const results = sorted.settings.map((proposal) => {
      const result = checkProposal(proposal, text, live.settings);
      if (result.status !== "applied") return result;
      const earlier = setBy.get(proposal.setting);
      if (earlier !== undefined && settings[proposal.setting] !== result.value) {
        return { status: "unclear" as const, effect: `Sentence ${earlier} already sets this to something else` };
      }
      Object.assign(settings, { [proposal.setting]: result.value });
      setBy.set(proposal.setting, id);
      return result;
    });
    const main = results.find((result) => result.status === "applied") ?? results[0];
    return { id, text, status: main?.status ?? "unclear", effect: results.map((result) => result.effect).join(". ") || null };
  });

  const from = { ...live.from };
  for (const name of setBy.keys()) from[name] = "policy";
  return { settings, from, sentences: checked };
}

/** "Always on" would sound like a yes to someone who asked for an exception. So a sentence that may weaken a check is refused. */
function aboutBuiltInCheck({ status, check, weakens }: PolicyAnswer["sentences"][number]): Pick<PolicySentence, "status" | "effect"> {
  // A vague sentence about no check in particular, such as "be sensible", weakens nothing. It stays unclear.
  const isAboutACheck = check !== null || status === "always_on";
  if (status === "refused" || (weakens && isAboutACheck)) return { status: "refused", effect: `${check ? REFUSALS[check] : ALWAYS_ON}, and no policy can change that` };
  return { status, effect: status === "always_on" ? `${ALWAYS_ON}, and no policy can switch it off` : null };
}

/** The limits that let more through than they do now. */
export function loosenedLimits(next: PolicySettings, now: PolicySettings): SettingName[] {
  return (Object.keys(next) as SettingName[]).filter((name) => isLooser(name, next[name], now[name]));
}

function isLooser(name: SettingName, next: PolicySettings[SettingName], now: PolicySettings[SettingName]): boolean {
  if (name === "missingPo") return now === "reject" && next === "ask";
  // Null means there is no such limit, and every limit lets more through when its number is higher.
  return now !== null && (next === null || next > now);
}

type Checked =
  | { status: "applied"; value: number | "ask" | "reject"; effect: string }
  | { status: "refused" | "unclear"; effect: string };

function checkProposal(proposal: Proposal, sentence: string, now: PolicySettings): Checked {
  const result = readProposal(proposal, sentence, now);
  if (result.status !== "applied" || !isLooser(proposal.setting, result.value, now[proposal.setting])) return result;
  return { ...result, effect: `${result.effect}, looser than now` };
}

function readProposal({ setting, value, quote }: Proposal, sentence: string, now: PolicySettings): Checked {
  const valueIsQuoted = setting === "missingPo" || contains(quote, value);
  if (!quote.trim() || !contains(sentence, quote) || !valueIsQuoted) {
    return { status: "unclear", effect: "The words quoted for this setting are not in the sentence" };
  }
  switch (setting) {
    case "smallPriceRisePct": {
      const percent = parsePercent(value);
      if (percent === null) return unreadable(value);
      const limit = DEFAULT_SETTINGS.smallPriceRisePct;
      if (percent > limit) return tooLoose(`${percent}%`, `${now.smallPriceRisePct}%`);
      return { status: "applied", value: percent, effect: `Small price rise: up to ${percent}%` };
    }
    case "smallPriceRisePerPo": {
      const amount = parseRupees(value);
      if (amount === null) return unreadable(value);
      const limit = DEFAULT_SETTINGS.smallPriceRisePerPo;
      if (amount > limit) return tooLoose(formatRupees(amount), formatRupees(now.smallPriceRisePerPo));
      return { status: "applied", value: amount, effect: `Small price rise: up to ${formatRupees(amount)} per order` };
    }
    case "missingPo":
      if (value === "ask") return { status: "applied", value, effect: "No PO number: ask a person" };
      if (value === "reject") return { status: "applied", value, effect: "No PO number: reject the invoice" };
      return { status: "refused", effect: REFUSALS.missing_po };
    case "financeSignoffAbove": {
      const amount = parseRupees(value);
      if (amount === null) return unreadable(value);
      return { status: "applied", value: amount, effect: `Finance lead signs above ${formatRupees(amount)}` };
    }
    case "maxInvoiceAgeDays": {
      const days = Number(/^(\d{1,4})\s*days?$/i.exec(value.trim())?.[1] ?? 0);
      if (days === 0) return { status: "unclear", effect: `Write the age limit in days, not "${value}"` };
      return { status: "applied", value: days, effect: `Invoices older than ${days} days go to a person` };
    }
  }
}

function unreadable(value: string): Checked {
  return { status: "unclear", effect: `"${value}" could not be read as a number` };
}

function tooLoose(asked: string, today: string): Checked {
  return { status: "refused", effect: `${asked} is looser than the built-in limit, so ${today} stays` };
}

function contains(text: string, part: string): boolean {
  const simple = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  return simple(text).includes(simple(part));
}

const SCALES: Record<string, number> = { k: 1e3, thousand: 1e3, lakh: 1e5, lac: 1e5, crore: 1e7, cr: 1e7 };

/** Paise from "Rs 50,000", "2 lakh" or "₹1.5 crore". Negative amounts make no sense as a limit. */
function parseRupees(text: string): number | null {
  const match = /^(.*\d)\s*(k|thousand|lakh|lac|crore|cr)s?\b/i.exec(text);
  const amount = match ? parseAmount(match[1]) : parseAmount(text);
  if (amount === null || amount < 0) return null;
  return match ? Math.round(amount * SCALES[match[2].toLowerCase()]) : amount;
}
