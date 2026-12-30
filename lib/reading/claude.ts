/**
 * One question to Claude, answered in a fixed shape. The only file that talks to the Claude API.
 * It checks how the answer ended, asks once more if the shape was wrong, and works out the real cost.
 */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { ZodType } from "zod";
import type { AiUsage } from "../types";
import { costMicroUsd } from "./cost";
import { ReadError, type ReadErrorKind, type Spent } from "./errors";

/** How hard Claude thinks before answering. Copying printed text needs little thought. */
const EFFORT = "low";
/** The most Claude may write, thinking included. One line needs about 800, and a 30-line invoice about 6,000. */
export const MAX_OUTPUT_TOKENS = 8_000;
/** The first try, plus one more if the answer didn't match the shape. */
export const MAX_TRIES = 2;
/** The longest we wait for an answer in all, retries included. */
const TIME_LIMIT_MS = 110_000;

interface Question<T> {
  model: string;
  purpose: AiUsage["purpose"];
  instructions: string;
  content: Anthropic.ContentBlockParam[];
  schema: ZodType<T>;
  /** Tests pass a client that never reaches the network. */
  client?: Anthropic;
}

export async function askClaude<T>(question: Question<T>): Promise<{ answer: T; usage: AiUsage }> {
  const client = question.client ?? clientFromKey();
  const { model, purpose } = question;
  const format = zodOutputFormat(question.schema);
  const usage: AiUsage = { model, purpose, inputTokens: 0, outputTokens: 0, costMicroUsd: 0, ms: 0 };
  const signal = AbortSignal.timeout(TIME_LIMIT_MS);
  const started = Date.now();

  for (let tries = 1; tries <= MAX_TRIES; tries++) {
    const message = await client.messages
      .parse(
        {
          model,
          max_tokens: MAX_OUTPUT_TOKENS,
          system: question.instructions,
          messages: [{ role: "user", content: question.content }],
          output_config: {
            effort: EFFORT,
            // By default the SDK throws on cut-off JSON, and the token counts we were charged for are lost.
            format: { ...format, parse: (text: string) => parseOrNull(format.parse, text) },
          },
        },
        { timeout: TIME_LIMIT_MS, maxRetries: 1, signal },
      )
      .catch((error: unknown) => {
        throw explainFailure(error, usage);
      });

    usage.inputTokens += message.usage.input_tokens;
    usage.outputTokens += message.usage.output_tokens;
    usage.costMicroUsd += costMicroUsd(model, message.usage.input_tokens, message.usage.output_tokens);
    usage.ms = Date.now() - started;

    if (message.stop_reason === "end_turn" && message.parsed_output !== null) {
      return { answer: message.parsed_output, usage };
    }
    const spent: Spent = { usage: [usage], costKnown: true };
    if (message.stop_reason === "refusal") {
      throw new ReadError("refused", "Claude declined to read this document. A person needs to handle it.", false, spent);
    }
    if (message.stop_reason === "max_tokens" || message.stop_reason === "model_context_window_exceeded") {
      throw new ReadError("too_long", "This document is too long to read in one go. Split it into smaller files.", false, spent);
    }
    // Otherwise the answer didn't match the shape or was cut off. That is worth one more try.
  }
  throw new ReadError("bad_answer", `Claude's answer was incomplete ${MAX_TRIES} times in a row. Try again.`, true, { usage: [usage], costKnown: true });
}

function clientFromKey(): Anthropic {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new ReadError("not_set_up", "Live reading is not set up here: the Claude API key is missing.", false);
  return new Anthropic({ apiKey });
}

function parseOrNull<T>(parse: (text: string) => T, text: string): T | null {
  try {
    return parse(text);
  } catch {
    return null;
  }
}

/** Turns an SDK error into a plain sentence. The order matters: the specific classes come first. */
function explainFailure(error: unknown, usageSoFar: AiUsage): ReadError {
  const fail = (kind: ReadErrorKind, message: string, canRetry: boolean, costKnown = true) =>
    new ReadError(kind, message, canRetry, { usage: usageSoFar.inputTokens > 0 ? [usageSoFar] : [], costKnown });

  if (error instanceof Anthropic.APIUserAbortError || error instanceof Anthropic.APIConnectionTimeoutError) {
    return fail("timeout", `Claude did not answer within ${TIME_LIMIT_MS / 1000} seconds. Try again.`, true, false);
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return fail("busy", "The connection to Claude was lost. Try again in a minute.", true, false);
  }
  if (error instanceof Anthropic.RateLimitError || error instanceof Anthropic.InternalServerError) {
    return fail("busy", "Claude is busy right now. Try again in a minute.", true);
  }
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError || error instanceof Anthropic.PaymentRequiredError) {
    return fail("not_set_up", "Live reading is not set up here: the Claude API key was not accepted.", false);
  }
  if (error instanceof Anthropic.APIError) {
    return fail("not_accepted", "Claude could not open this file. If it is protected or very large, save a plain copy and upload that.", false);
  }
  return fail("busy", "Something went wrong while talking to Claude. Try again.", true, false);
}
