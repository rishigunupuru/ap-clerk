/** Which model reads, and what a call costs. One US dollar is 1,000,000 micro-dollars. */

/** US dollars per million tokens, which is the same as micro-dollars per token. */
const PRICES: Record<string, { input: number; output: number }> = {
  "claude-sonnet-5-6": { input: 2, output: 10 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
};

/** Haiku costs five times more when the prompt is longer than this. */
const HAIKU_LONG_PROMPT = 100_000;

export function readerModel(): string {
  return withPrice(process.env.READER_MODEL || "claude-haiku-5-5");
}

/** A different model reads a scan the second time, because two copies of one model can make the same mistake. */
export function secondReaderModel(): string {
  return withPrice(process.env.SECOND_READER_MODEL || "claude-sonnet-5-6");
}

/** Sorting policy sentences takes more judgement than copying printed text. */
export function policyModel(): string {
  return withPrice(process.env.POLICY_MODEL || "claude-sonnet-5-6");
}

/** Stops before the call, because a model without a price would spend money we can't count. */
function withPrice(model: string): string {
  if (!PRICES[model]) throw new Error(`Add a price for the model ${model} in lib/reading/cost.ts`);
  return model;
}

/** Rounded up, so many small calls never add up to more than we counted. */
export function costMicroUsd(model: string, inputTokens: number, outputTokens: number): number {
  const price = PRICES[withPrice(model)];
  const times = model === "claude-haiku-5-5" && inputTokens > HAIKU_LONG_PROMPT ? 5 : 1;
  return Math.ceil((inputTokens * price.input + outputTokens * price.output) * times);
}
