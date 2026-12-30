/** The browser code that has no screen: the live stream and how numbers are written. */
import { afterEach, expect, test, vi } from "vitest";
import { count, formatCost, formatDate, formatSeconds, formatTime, quantity } from "../../lib/client/format";
import { followRuns, getLiveRun, startRun } from "../../lib/client/live-runs";
import type { StreamEvent } from "../../lib/types";

afterEach(() => vi.unstubAllGlobals());

/** Makes fetch answer with these pieces of text, then close or break the connection. */
function answerWith(pieces: string[], breaks = false) {
  const body = new ReadableStream({
    start(controller) {
      pieces.forEach((piece) => controller.enqueue(new TextEncoder().encode(piece)));
      if (!breaks) controller.close();
    },
    pull(controller) {
      if (breaks) controller.error(new Error("connection lost"));
    },
  });
  vi.stubGlobal("fetch", async () => new Response(body));
}

const line = (event: StreamEvent) => JSON.stringify(event) + "\n";
const started = (runId: string): StreamEvent => ({ type: "run", runId, fileName: "a.pdf", index: 0, count: 1 });
const received = (runId: string): StreamEvent => ({ type: "stage", runId, stage: { key: "receive", name: "Receive", status: "done", summary: "1 page.", ms: 90 } });

test("a line that arrives in two pieces is read once, whole", async () => {
  const text = line(started("a")) + line(received("a")) + line({ type: "done", runId: "a", state: "finished", outcome: "approved", sentence: "Approved." });
  answerWith([text.slice(0, 70), text.slice(70)]);
  const seen: string[] = [];
  await followRuns({ example: "clean" }, (event) => seen.push(event.type));
  expect(seen).toEqual(["run", "stage", "done"]);
  expect(getLiveRun("a")).toMatchObject({ connection: "finished" });
  expect(getLiveRun("a")!.stages.map((stage) => stage.status)).toEqual(["done", "waiting", "waiting", "waiting", "waiting", "waiting", "waiting"]);
});

test("starting resolves with the id even if the connection drops later", async () => {
  answerWith([line(started("b")), line(received("b"))], true);
  expect(await startRun({ example: "clean" })).toBe("b");
  await vi.waitFor(() => expect(getLiveRun("b")!.connection).toBe("dropped"));
});

test("an error before the invoice has an id is shown to the visitor", async () => {
  answerWith([line({ type: "error", runId: null, message: "The file has 20 pages. The limit is 15." })]);
  await expect(startRun({ example: "clean" })).rejects.toThrow("The file has 20 pages. The limit is 15.");
});

test("a refused request shows the server's own message", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ message: "You have used all 15 readings." }, { status: 429 }));
  await expect(startRun({ example: "clean" })).rejects.toThrow("You have used all 15 readings.");
});

test("numbers, dates and times are written plainly", () => {
  expect([formatSeconds(40), formatSeconds(840), formatSeconds(14200)]).toEqual(["under 0.1 s", "0.8 s", "14 s"]);
  expect(formatDate("2026-12-28")).toBe("28 Dec 2026");
  expect(formatTime("2026-12-30T12:11:02Z")).toBe("30 Dec, 5:41 pm");
  expect(formatCost(12400)).toBe("$0.012");
  expect([count(1, "check"), count(3, "check")]).toEqual(["1 check", "3 checks"]);
  expect([quantity(4000, "box"), quantity(1, "piece"), quantity(5, "kg")]).toEqual(["4,000 boxes", "1 piece", "5 kg"]);
});
