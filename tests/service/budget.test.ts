/** What happens to the budget when Claude answers, fails or is never asked. Claude itself is replaced by a stand-in. */
import { randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import { query } from "@/lib/db/client";
import { POOL_LIMITS, reserve, spentByPool } from "@/lib/db/spend";
import { NextRequest } from "next/server";
import * as testRead from "@/app/api/test/read/route";
import * as enter from "@/app/enter/[code]/route";
import { SPECS } from "@/lib/demo/specs";
import { specToReading } from "@/lib/demo/invoice-pdf";
import { specToQuality } from "@/lib/demo/invoice-spec";
import { maxCostMicroUsd, ReadError, type FileInfo } from "@/lib/reading";
import { usesTestReader } from "@/lib/service/reader";
import type { AiUsage, ReadResult } from "@/lib/types";
import type { DashboardView, PolicyPage, SessionView } from "@/lib/views";
import { setUpServiceDatabase } from "../support/setup";
import { sampleFile } from "@/lib/reading/test-reader";
import { fileForm, Visitor } from "../support/visitor";

setUpServiceDatabase("budget");

const claude = vi.hoisted(() => ({
  readInvoice: vi.fn(), savedReadings: {} as Record<string, unknown>,
  savedPolicy: {
    settings: { smallPriceRisePct: 1, smallPriceRisePerPo: 200_000, missingPo: "reject", financeSignoffAbove: 10_000_000, maxInvoiceAgeDays: 180 },
    from: { smallPriceRisePct: "policy", smallPriceRisePerPo: "policy", missingPo: "policy", financeSignoffAbove: "policy", maxInvoiceAgeDays: "policy" },
    sentences: [{ id: 1, text: "Buyers may accept a price up to 1% above the purchase order.", status: "applied", effect: "Small price rise: up to 1%" }],
  },
}));
vi.mock("@/lib/reading", async (original) => ({ ...(await original<object>()), readInvoice: claude.readInvoice }));
vi.mock("@/lib/demo/saved-readings.json", () => ({ default: claude.savedReadings }));
vi.mock("@/lib/demo/saved-policy.json", () => ({ default: claude.savedPolicy }));

const usage = (costMicroUsd: number): AiUsage => ({ model: "stand-in", purpose: "read", inputTokens: 100, outputTokens: 10, costMicroUsd, ms: 5 });
const answer = (spec: string, cost = 12_000): ReadResult =>
  ({ reading: specToReading(SPECS[spec]), quality: specToQuality(SPECS[spec]), usage: [usage(cost)], source: "live" });
/** What other visitors have used of the public budget. */
const othersUsed = (micro: number) => query("insert into spend (id, pool, workspace_id, reserved_micro) values ($1, 'public', 'someone else', $2)", [randomUUID(), micro]);
const usedUp = () => othersUsed(POOL_LIMITS.public);
const rows = () => query("select reserved_micro > 0 as reserved, actual_micro as actual from spend order by created_at");

beforeEach(async () => {
  vi.stubEnv("ANTHROPIC_API_KEY", "sk-never-used");
  claude.readInvoice.mockReset();
  for (const key of Object.keys(claude.savedReadings)) delete claude.savedReadings[key];
  await new Visitor().get("/api/session"); // creates the tables
  await query("delete from spend");
});

it("sets money aside before asking, and records the real cost afterwards", async () => {
  let setAside = 0;
  claude.readInvoice.mockImplementation(async () => {
    setAside = (await spentByPool()).public;
    return answer("clean");
  });
  const visitor = new Visitor();
  const [run] = await visitor.example("clean");
  expect(setAside).toBeGreaterThan(5_000); // The most one digital page can cost, about a cent.
  expect((await spentByPool()).public).toBe(12_000);
  expect(run).toMatchObject({ outcome: "approved", ai: { source: "live", readings: 1, costMicroUsd: 12_000, model: "stand-in" } });
  expect((await visitor.get<DashboardView>("/api/dashboard")).invoices.map((run) => run.costMicroUsd)).toEqual([12_000]);
  expect(await visitor.get<SessionView>("/api/session")).toMatchObject({ pool: "public", liveReading: true, message: "You have 14 live readings left." });
});

it("the stand-in for local tests can never be switched on at Vercel", async () => {
  claude.readInvoice.mockResolvedValue(answer("clean"));
  vi.stubEnv("TEST_READER", "1");
  vi.stubEnv("VERCEL", "1");
  expect((await new Visitor().example("clean"))[0].ai!.model).toBe("stand-in");
  expect(claude.readInvoice).toHaveBeenCalledOnce();
  vi.stubEnv("VERCEL", undefined);
  expect((await new Visitor().example("clean"))[0].ai!.model).toBe("test reader, no AI");
  expect(claude.readInvoice).toHaveBeenCalledOnce();

  const local = process.env.DATABASE_URL;
  vi.stubEnv("DATABASE_URL", "postgres://clerk:secret@ep-cool-name.neon.tech/clerk");
  expect(usesTestReader(), "a real database is never used with made-up readings").toBe(false);
  vi.stubEnv("DATABASE_URL", local);
  vi.stubEnv("TEST_READER", undefined);
});

it("a recheck, an answer or a delivery never asks Claude again", async () => {
  claude.readInvoice.mockResolvedValue(answer("messy"));
  const visitor = new Visitor();
  const [run] = await visitor.example("messy");
  await visitor.post(`/api/runs/${run.id}/recheck`);
  await visitor.act(run.id, { type: "confirm_po", poNumber: "PO-2011" });
  expect(claude.readInvoice).toHaveBeenCalledOnce();
});

it.each([
  ["never charged us", { usage: [], costKnown: true }, []],
  ["charged for a useless answer", { usage: [usage(9_000)], costKnown: true }, [{ reserved: true, actual: 9_000 }]],
  ["may have charged us", { usage: [], costKnown: false }, [{ reserved: true, actual: null }]],
])("when a reading fails and Claude %s, the budget says so", async (_name, spent, expected) => {
  claude.readInvoice.mockRejectedValue(new ReadError("busy", "Claude is busy right now. Try again in a minute.", true, spent));
  const visitor = new Visitor();
  const [run] = await visitor.example("clean");
  expect(run).toMatchObject({ state: "could_not_finish", outcome: null, errorMessage: "Claude is busy right now. Try again in a minute.", reading: null });
  expect(await rows()).toEqual(expected);
});

it("when the budget is used up, uploads are paused and nothing is asked", async () => {
  await usedUp();
  const visitor = new Visitor();
  const message = "Live reading is paused, because this demo has used up its AI budget.";
  expect(await visitor.get<SessionView>("/api/session")).toMatchObject({ liveReading: false, message });
  // Refused before the file is stored. Otherwise files that nobody can read would fill the database.
  expect(await visitor.refused("/api/runs", fileForm(await sampleFile("/samples/DF-2612.pdf")))).toEqual({ status: 503, message });
  expect(await visitor.refused("/api/runs", { fool: { unitPrice: 132_500 } })).toEqual({ status: 503, message });
  expect((await visitor.get<DashboardView>("/api/dashboard")).invoices).toEqual([]);
  expect((await visitor.refused("/api/policy/draft", { text: "Pay on time." }))).toEqual({ status: 503, message });
  expect(claude.readInvoice).not.toHaveBeenCalled();
});

it("then an example uses its saved reading, and says so", async () => {
  await usedUp();
  const { createHash } = await import("node:crypto");
  const file = await sampleFile("/samples/DF-2612.pdf");
  claude.savedReadings[createHash("sha256").update(file).digest("hex")] = answer("clean", 30_000);
  const visitor = new Visitor();
  const [run] = await visitor.example("clean");
  expect(run).toMatchObject({ outcome: "approved", ai: { source: "saved", costMicroUsd: 0, model: "stand-in" } });
  expect(run.stages[1].summary).toMatch(/^Live reading wasn't possible, so an earlier real reading of this same file was used\./);
  expect((await visitor.get<SessionView>("/api/session")).message).toContain("The examples still work");
  // An example without a saved reading says that it is paused.
  expect((await visitor.example("bank"))[0]).toMatchObject({ state: "could_not_finish", errorMessage: expect.stringContaining("paused") });
});

it("and the unchanged sample policy uses its saved reading, and says so", async () => {
  await usedUp();
  const visitor = new Visitor();
  const { sample } = await visitor.get<PolicyPage>("/api/policy");
  const { draft, live } = await visitor.post<PolicyPage>("/api/policy/draft", { text: sample });
  expect(draft).toMatchObject({ ...claude.savedPolicy, aiSource: "saved", status: "draft", sourceText: sample });
  expect(live.aiSource, "the built-in limits were never read").toBeNull();
  await visitor.post("/api/policy/test", { id: draft!.id });
  expect((await visitor.post<PolicyPage>("/api/policy/approve", { id: draft!.id })).live.settings.smallPriceRisePct).toBe(1);
  expect((await visitor.refused("/api/policy/draft", { text: `${sample} Pay on time.` })).status, "any other text needs Claude").toBe(503);
});

it("one visitor gets 15 readings, and the last invoice still gets a clear message", async () => {
  claude.readInvoice.mockResolvedValue(answer("clean"));
  const visitor = new Visitor();
  for (let i = 0; i < 15; i++) await reserve("public", visitor.id, 1_000);
  const [run] = await visitor.example("clean");
  expect(run.errorMessage).toBe("You have used all your live readings.");
  expect(await visitor.refused("/api/runs", fileForm(await sampleFile("/samples/DF-2612.pdf")))).toMatchObject({ status: 503, message: "You have used all your live readings." });
  expect((await new Visitor().example("clean"))[0].outcome, "others are not affected").toBe("approved");
});

it("one visitor can't spend everyone's money: a big file is refused, and others go on", async () => {
  claude.readInvoice.mockResolvedValue(answer("clean"));
  const visitor = new Visitor();
  await reserve("public", visitor.id, 299_000);
  expect(await visitor.refused("/api/runs", fileForm(await sampleFile("/samples/DF-2612.pdf"))))
    .toEqual({ status: 503, message: "Your share of the AI budget is too small for this. Something shorter may still work." });
  expect(await visitor.get<SessionView>("/api/session")).toMatchObject({ liveReading: false, message: "You have used all your live readings." });
  expect((await new Visitor().example("clean"))[0].outcome).toBe("approved");
});

it("a new visitor's copy is only made when it is needed", async () => {
  const visitor = new Visitor("examples");
  const copies = () => query("select 1 from workspaces where id = $1", [visitor.id]);
  const before = await visitor.get<SessionView>("/api/session");
  expect(await copies()).toHaveLength(0);
  await visitor.get("/api/dashboard");
  expect(await copies()).toHaveLength(1);
  expect(await visitor.get<SessionView>("/api/session"), "both answers are the same").toEqual(before);
});

it("too many new visitors in an hour are asked to come back, and private links still work", async () => {
  await query("insert into workspaces (id, kind, pool) select 'busy-' || n, 'visitor', 'public' from generate_series(1, 300) n");
  const visitor = new Visitor("examples");
  const response = await visitor.send("GET", "/api/dashboard");
  expect([response.status, await response.json()]).toEqual([503, { message: "This demo has had too many new visitors in the last hour. Please try again later." }]);

  vi.stubEnv("REVIEWER_CODE", "sesame-reviewer");
  await enter.GET(new NextRequest("https://clerk.test/enter/sesame-reviewer", { headers: { cookie: `workspace=${visitor.id}` } }), { params: Promise.resolve({ code: "sesame-reviewer" }) });
  expect(await visitor.get<SessionView>("/api/session")).toMatchObject({ pool: "reviewer" });
  expect((await visitor.get<DashboardView>("/api/dashboard")).invoices).toEqual([]);

  await query("update workspaces set created_at = now() - interval '61 minutes', last_used_at = now() where id like 'busy-%'");
  expect((await new Visitor("examples").send("GET", "/api/dashboard")).status).toBe(200);
  await query("delete from workspaces where id like 'busy-%'");
});

it("two invoices can't both take the last of the budget", async () => {
  // Slow enough that both have asked for money before the first one is done.
  claude.readInvoice.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve(answer("clean")), 400)));
  const one: FileInfo = await (await vi.importActual<typeof import("@/lib/reading")>("@/lib/reading")).inspectFile(await sampleFile("/samples/DF-2612.pdf"), "application/pdf");
  await othersUsed(POOL_LIMITS.public - Math.round(maxCostMicroUsd(one) * 1.5));
  const runs = (await Promise.all([new Visitor(), new Visitor()].map((visitor) => visitor.example("clean")))).flat();
  expect(runs.map((run) => run.state).sort()).toEqual(["could_not_finish", "finished"]);
  expect((await spentByPool()).public).toBeLessThanOrEqual(POOL_LIMITS.public);
});

it("the scoring route returns the plain reading and uses the testing budget", async () => {
  vi.stubEnv("TESTING_CODE", "sesame-testing");
  claude.readInvoice.mockResolvedValue(answer("clean"));
  const call = async (headers: Record<string, string> = {}) => testRead.POST(new Request("https://clerk.test/api/test/read", {
    method: "POST", body: Buffer.from(await sampleFile("/samples/DF-2612.pdf")), headers: { "content-type": "application/pdf", "x-testing-code": "sesame-testing", ...headers },
  }));
  expect(await (await call()).json()).toEqual(JSON.parse(JSON.stringify(answer("clean"))));
  await call({ "x-model": "claude-haiku-5-5" });
  expect(claude.readInvoice.mock.lastCall![1]).toEqual({ models: { first: "claude-haiku-5-5", second: "claude-haiku-5-5" } });
  expect(await spentByPool()).toMatchObject({ public: 0, testing: 24_000 });

  await reserve("testing", "someone else", POOL_LIMITS.testing - 24_000);
  expect((await call()).status).toBe(503);
});
