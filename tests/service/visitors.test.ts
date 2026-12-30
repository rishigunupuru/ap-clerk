/** Two visitors never see or touch each other's things, other websites are refused, and errors never leak how the app works. */
import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import * as health from "@/app/api/health/route";
import * as testRead from "@/app/api/test/read/route";
import * as enter from "@/app/enter/[code]/route";
import { query } from "@/lib/db/client";
import type { OrderView, SessionView } from "@/lib/views";
import nextConfig from "@/next.config";
import { proxy } from "@/proxy";
import { setUpServiceDatabase, setUpTestReader } from "../support/setup";
import { delivery, Visitor } from "../support/visitor";

setUpServiceDatabase("visitors");
setUpTestReader();
afterEach(() => { vi.restoreAllMocks(); });

it("one visitor can't see, answer or download another visitor's invoice", async () => {
  const [owner, stranger] = [new Visitor(), new Visitor()];
  const [run] = await owner.example("bank");
  await stranger.example("bank");
  const before = await owner.run(run.id);

  const attempts: [method: "GET" | "POST", path: string, body?: unknown][] = [
    ["GET", `/api/runs/${run.id}`], ["GET", `/api/runs/${run.id}/file`], ["POST", `/api/runs/${run.id}/recheck`, {}],
    ["POST", `/api/runs/${run.id}/actions`, { action: { type: "bank_misprint", reason: "Let me through" }, attempt: 1 }],
    ["POST", `/api/runs/${run.id}/actions`, { action: { type: "reject", why: "fraud" }, attempt: 1 }],
  ];
  for (const [method, path, body] of attempts) {
    const response = await stranger.send(method, path, body);
    expect(response.status, path).toBe(404);
    expect(await response.text(), "says nothing about the invoice").not.toMatch(/SBP|0099|Balaji/);
  }
  expect(await owner.run(run.id)).toEqual(before);
  expect(new Uint8Array(await (await owner.send("GET", `/api/runs/${run.id}/file`)).arrayBuffer()).slice(0, 4)).toEqual(new Uint8Array([37, 80, 68, 70]));
});

it("lists, orders, deliveries and resets stay inside one workspace", async () => {
  const [one, other] = [new Visitor(), new Visitor()];
  const [run] = await one.example("short");
  await other.example("short");
  await other.deliver(delivery("PO-2004", 20));

  expect((await one.order("PO-2004")).lines[0].accepted, "their delivery isn't mine").toBe(80);
  expect((await one.run(run.id)).outcome).toBe("held");
  await other.post("/api/reset");
  expect((await one.order("PO-2004")).invoices.map((invoice) => invoice.id)).toEqual([run.id]);
  expect((await other.get<OrderView>("/api/orders/PO-2004")).invoices.map((invoice) => invoice.id), "back to the first queue").toEqual(["start-short"]);
});

it("an invoice from before the demo has no page, and unknown things are not found", async () => {
  const visitor = new Visitor();
  for (const path of ["/api/runs/past-1", "/api/runs/past-1/file", "/api/runs/nothing", "/api/runs/a\u0000b", "/api/runs/a\u0000b/file", "/api/orders/PO-9999", "/api/orders/PO\u0000"]) {
    expect((await visitor.send("GET", path)).status, path).toBe(404);
  }
  expect((await visitor.send("GET", "/api/invoices?search=%00")).status).toBe(400);
  expect((await visitor.refused("/api/runs", { example: "nothing" })).status).toBe(404);
  expect((await visitor.refused("/api/receipts/preview", delivery("PO-9999", 1))).status).toBe(404);
});

it("refuses a request from another website, and one without a cookie", async () => {
  const visitor = new Visitor();
  for (const origin of ["https://evil.test", "null", "https://clerk.test.evil.test"]) {
    const response = await visitor.send("POST", "/api/reset", {}, { origin });
    expect(response.status, origin).toBe(400);
  }
  expect((await visitor.send("GET", "/api/session", undefined, { cookie: "" })).status).toBe(400);
  expect((await visitor.send("GET", "/api/session", undefined, { cookie: "workspace=1' or '1'='1" })).status).toBe(400);
});

it("refuses anything with the wrong shape, in plain words", async () => {
  const visitor = new Visitor();
  const [run] = await visitor.example("short");
  const bad: [string, unknown][] = [
    ["/api/runs", {}], ["/api/runs", { fool: { unitPrice: -5 } }], ["/api/runs", { fool: { unitPrice: 0 } }], ["/api/runs", { fool: { unitPrice: "850" } }],
    ["/api/runs", { fool: { bankAccount: "<script>" } }],
    [`/api/runs/${run.id}/actions`, { action: { type: "approve" }, attempt: 1 }], [`/api/runs/${run.id}/actions`, { action: { type: "raise_po", amount: 1.5 }, attempt: 1 }],
    [`/api/runs/${run.id}/actions`, { action: { type: "reject", why: "other", reason: "x".repeat(301) }, attempt: 1 }],
    ...[20.5, 1e300, 0].map((qty): [string, unknown] => [`/api/runs/${run.id}/actions`, { action: { type: "credit_note", number: "CN/1", lineNo: 1, qty }, attempt: 1 }]),
    ["/api/receipts/preview", { poNumber: "PO-2004" }], ["/api/receipts", delivery("PO-2004", 20)], ["/api/policy/draft", { text: "  " }],
    // The database can't store a zero character or half an emoji. These used to end in an error on our side.
    ["/api/receipts/preview", delivery("PO-2004", 5, { challanNo: "a\u0000b" })], ["/api/policy/draft", { text: "Pay on time.\u0000" }],
    [`/api/runs/${run.id}/actions`, { action: { type: "reject", why: "other", reason: "a\u0000b" }, attempt: 1 }],
    [`/api/runs/${run.id}/actions`, { action: { type: "reject", why: "other", reason: "a\ud83d" }, attempt: 1 }],
  ];
  for (const [path, body] of bad) {
    expect(await visitor.refused(path, body), `${path} ${JSON.stringify(body)}`)
      .toEqual({ status: 400, message: "Something in this request is missing or has a wrong value." });
  }
});

it("every answer tells the browser that no other website may show it in a frame", async () => {
  const [{ source, headers }] = await nextConfig.headers!();
  expect(source).toBe("/:path*");
  expect(Object.fromEntries(headers.map(({ key, value }) => [key, value]))).toEqual({
    // "self" and not "none", because the invoice page shows PDFs from this site.
    "Content-Security-Policy": "frame-ancestors 'self'; object-src 'self'; base-uri 'self'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
  });
  expect(nextConfig.poweredByHeader).toBe(false);
});

it("an error on our side is logged but never shown", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const visitor = new Visitor();
  await visitor.get("/api/session");
  await query("alter table receipts rename to receipts_gone");
  try {
    const response = await visitor.send("GET", "/api/orders/PO-2004");
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ message: "Something went wrong on our side. Try again." });
    expect(log).toHaveBeenCalledOnce();
  } finally {
    await query("alter table receipts_gone rename to receipts");
  }
});

// ---------------------------------------------------------------- the cookie and private links

it("a new visitor gets a private cookie, and an existing one keeps theirs", () => {
  const first = proxy(new NextRequest("https://clerk.test/"));
  const cookie = first.headers.get("set-cookie")!;
  const id = /workspace=([0-9a-f-]{36})/.exec(cookie)![1];
  expect(cookie).toMatch(/HttpOnly/i);
  expect(cookie).toMatch(/SameSite=lax/i);
  expect(first.headers.get("x-middleware-request-cookie"), "the page behind it sees the cookie at once").toContain(id);

  vi.stubEnv("NODE_ENV", "production");
  expect(proxy(new NextRequest("https://clerk.test/")).headers.get("set-cookie")).toMatch(/Secure/i);
  vi.stubEnv("NODE_ENV", "test");

  const back = proxy(new NextRequest("https://clerk.test/", { headers: { cookie: `workspace=${id}` } }));
  expect(back.headers.get("set-cookie")).toBeNull();
  const forged = proxy(new NextRequest("https://clerk.test/", { headers: { cookie: "workspace=admin" } }));
  expect(forged.headers.get("set-cookie")).toMatch(/workspace=[0-9a-f-]{36}/);
});

it("a private link gives its own budget, and a wrong or unset code gives nothing", async () => {
  vi.stubEnv("REVIEWER_CODE", "sesame-reviewer");
  vi.stubEnv("OWNER_CODE", "");
  vi.stubEnv("TESTING_CODE", undefined);
  const visitor = new Visitor();
  const open = (code: string) => enter.GET(
    new NextRequest(`https://clerk.test/enter/${code}`, { headers: { cookie: `workspace=${visitor.id}` } }), { params: Promise.resolve({ code }) });

  for (const wrong of ["sesame", "", "undefined", "sesame-reviewer2"]) expect((await open(wrong)).status, wrong).toBe(404);
  expect((await visitor.get<SessionView>("/api/session")).pool).toBe("public");
  const response = await open("sesame-reviewer");
  expect([response.status, response.headers.get("location")]).toEqual([307, "https://clerk.test/"]);
  expect(await visitor.get<SessionView>("/api/session")).toEqual({ pool: "reviewer", liveReading: true, message: null, needsPerson: 0 });
});

it("the scoring route doesn't exist without the testing code", async () => {
  vi.stubEnv("TESTING_CODE", "sesame-testing");
  const call = (headers: Record<string, string>) =>
    testRead.POST(new Request("https://clerk.test/api/test/read", { method: "POST", body: "x", headers: { "content-type": "application/pdf", ...headers } }));
  expect((await call({})).status).toBe(404);
  expect((await call({ "x-testing-code": "sesame" })).status).toBe(404);
  expect((await call({ "x-testing-code": "sesame-testing", "content-type": "text/plain" })).status).toBe(400);
  const broken = await call({ "x-testing-code": "sesame-testing" });
  expect([broken.status, (await broken.json()).kind]).toEqual([502, "broken"]);
});

it("the health check says what is there and nothing more", async () => {
  vi.stubEnv("ANTHROPIC_API_KEY", "sk-secret");
  expect(await (await health.GET()).json()).toEqual({ ok: true, database: true, ai: true });
  vi.stubEnv("ANTHROPIC_API_KEY", undefined);
  expect(await (await health.GET()).json()).toEqual({ ok: true, database: true, ai: false });
});
