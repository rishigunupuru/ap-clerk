/**
 * Sends an invoice to the server and follows its live progress.
 * The progress is kept here, outside React, so it survives moving from the first screen to the invoice's own page.
 */
import type { FoolEdits } from "../demo/fool";
import type { Stage, StageKey, StreamEvent } from "../types";
import { ApiError, callApi, jsonPost } from "./api";
import { WAITING_STAGES } from "./stages";

export type RunInput =
  | File
  | { example: string; again?: boolean }
  | { fool: FoolEdits };

export interface LiveRun {
  fileName: string;
  stages: Stage[];
  /** When this browser saw each stage start. */
  startedAt: Partial<Record<StageKey, number>>;
  /** "dropped" means the connection ended early. The server carries on, so the page asks it how far it got. */
  connection: "open" | "finished" | "dropped";
}

const runs = new Map<string, LiveRun>();
const listeners = new Set<() => void>();

export function getLiveRun(id: string): LiveRun | undefined {
  return runs.get(id);
}

export function onLiveChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function update(id: string, next: LiveRun): void {
  runs.set(id, next);
  listeners.forEach((listener) => listener());
}

/** Starts one invoice. Resolves with its id as soon as the server has given it one; the progress carries on. */
export function startRun(input: RunInput): Promise<string> {
  return new Promise((resolve, reject) => {
    followRuns(input, (event) => {
      if (event.type === "run") resolve(event.runId);
      if (event.type === "error" && !event.runId) reject(new ApiError(event.message, 500));
    }).then(() => reject(new ApiError("The server stopped before it started. Try again.", 500)), reject);
  });
}

/** Starts one or more invoices and calls onEvent for each line the server sends. Resolves when the server is done. */
export async function followRuns(input: RunInput, onEvent: (event: StreamEvent) => void): Promise<void> {
  const response = await callApi("/api/runs", requestFor(input));
  const started = new Set<string>();
  try {
    for await (const line of linesOf(response)) {
      const event = JSON.parse(line) as StreamEvent;
      if (event.type === "run") started.add(event.runId);
      remember(event);
      onEvent(event);
    }
  } finally {
    for (const id of started) close(id, "dropped");
  }
}

function requestFor(input: RunInput): RequestInit {
  if (!(input instanceof File)) return jsonPost(input);
  const form = new FormData();
  form.append("file", input);
  return { method: "POST", body: form };
}

function remember(event: StreamEvent): void {
  if (event.type === "run") update(event.runId, { fileName: event.fileName, stages: WAITING_STAGES, startedAt: {}, connection: "open" });
  if (event.type === "done" || event.type === "error") close(event.runId, "finished");
  if (event.type !== "stage") return;

  const run = runs.get(event.runId);
  if (!run) return;
  const { stage } = event;
  update(event.runId, {
    ...run,
    stages: run.stages.map((old) => (old.key === stage.key ? stage : old)),
    startedAt: stage.status === "running" ? { ...run.startedAt, [stage.key]: Date.now() } : run.startedAt,
  });
}

function close(id: string | null, connection: "finished" | "dropped"): void {
  const run = id ? runs.get(id) : undefined;
  if (id && run?.connection === "open") update(id, { ...run, connection });
}

/** Splits a streamed response into lines. A line can arrive in several pieces. */
async function* linesOf(response: Response): AsyncGenerator<string> {
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  while (true) {
    const { done, value } = await reader.read();
    rest += value ?? "";
    const lines = rest.split("\n");
    rest = done ? "" : lines.pop()!;
    for (const line of lines) if (line.trim()) yield line;
    if (done) return;
  }
}
