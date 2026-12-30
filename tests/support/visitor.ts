/** A visitor who calls the real API routes, each with their own cookie. No web server is needed. */
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { expect, vi } from "vitest";
import * as dashboard from "@/app/api/dashboard/route";
import * as invoices from "@/app/api/invoices/route";
import * as monthEnd from "@/app/api/month-end/route";
import * as orders from "@/app/api/orders/route";
import * as order from "@/app/api/orders/[po]/route";
import * as policy from "@/app/api/policy/route";
import * as policyApprove from "@/app/api/policy/approve/route";
import * as policyDraft from "@/app/api/policy/draft/route";
import * as policyTest from "@/app/api/policy/test/route";
import * as receipts from "@/app/api/receipts/route";
import * as receiptsPreview from "@/app/api/receipts/preview/route";
import * as reset from "@/app/api/reset/route";
import * as runs from "@/app/api/runs/route";
import * as run from "@/app/api/runs/[id]/route";
import * as runActions from "@/app/api/runs/[id]/actions/route";
import * as runFile from "@/app/api/runs/[id]/file/route";
import * as runRecheck from "@/app/api/runs/[id]/recheck/route";
import * as session from "@/app/api/session/route";
import { createWorkspace } from "@/lib/db/workspace";
import type { Action, StreamEvent } from "@/lib/types";
import type { ActionResult, DeliveryInput, DeliveryPreview, DeliveryResult, OrderView, RunDetail } from "@/lib/views";

/** What the routes asked to finish after answering. On a real server, Next.js takes care of these. */
const background: Promise<unknown>[] = [];
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (task: Promise<unknown> | (() => unknown)) => background.push(Promise.resolve(typeof task === "function" ? task() : task)),
}));
export const backgroundWork = () => Promise.all(background.splice(0));

type Handler = (request: NextRequest, context: { params: Promise<never> }) => Promise<Response>;
/** "*" stands for one part of the address, which the route gets as its parameter. */
const ROUTES: Record<string, { GET?: unknown; POST?: unknown; param?: string }> = {
  "/api/invoices": invoices, "/api/orders": orders,
  "/api/session": session, "/api/dashboard": dashboard, "/api/month-end": monthEnd, "/api/reset": reset,
  "/api/policy": policy, "/api/policy/draft": policyDraft, "/api/policy/test": policyTest, "/api/policy/approve": policyApprove,
  "/api/receipts": receipts, "/api/receipts/preview": receiptsPreview, "/api/orders/*": { ...order, param: "po" },
  "/api/runs": runs, "/api/runs/*": { ...run, param: "id" }, "/api/runs/*/actions": { ...runActions, param: "id" },
  "/api/runs/*/file": { ...runFile, param: "id" }, "/api/runs/*/recheck": { ...runRecheck, param: "id" },
};
const SITE = "https://clerk.test";

export class Visitor {
  readonly id = randomUUID() as string;
  /** Most tests want nothing in the queue except what they put there. A real visitor starts with the example invoices. */
  private ready: Promise<void> | null = null;

  constructor(private readonly queue: "empty" | "examples" = "empty") {}

  /** `body` is sent as JSON, or as a form when it is one. */
  async send(method: "GET" | "POST", path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Response> {
    if (this.queue === "empty") await (this.ready ??= createWorkspace(this.id, "visitor", "public"));
    const [address] = path.split("?");
    const value = address.split("/")[3];
    const route = ROUTES[address] ?? ROUTES[address.replace(value, "*")];
    const isForm = body instanceof FormData;
    const request = new NextRequest(`${SITE}${path}`, {
      method,
      headers: { host: "clerk.test", cookie: `workspace=${this.id}`, ...(method === "POST" && { origin: SITE }), ...headers },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
    const params = Promise.resolve((route.param ? { [route.param]: value } : {}) as never);
    return (route[method] as Handler)(request, { params });
  }

  /** The answer, which must be a success. */
  async get<T>(path: string): Promise<T> {
    return answerOf<T>(await this.send("GET", path));
  }

  async post<T>(path: string, body: unknown = {}): Promise<T> {
    return answerOf<T>(await this.send("POST", path, body));
  }

  /** The refusal, which must be one. */
  async refused(path: string, body: unknown = {}): Promise<{ status: number; message: string }> {
    const response = await this.send("POST", path, body);
    expect(response.ok, `${path} should have been refused`).toBe(false);
    return { status: response.status, message: (await response.json()).message };
  }

  /** Sends an example, a "Try to fool it" invoice or a file, and waits for the whole stream. */
  async start(body: unknown): Promise<StreamEvent[]> {
    const response = await this.send("POST", "/api/runs", body);
    expect(response.status, response.ok ? "" : await response.clone().text()).toBe(200);
    const lines = (await response.text()).trim().split("\n");
    await backgroundWork();
    return lines.map((line) => JSON.parse(line) as StreamEvent);
  }

  /** The invoices of an example, in the order of its files. */
  async example(key: string, again = false): Promise<RunDetail[]> {
    return this.openAll(await this.start({ example: key, again }));
  }

  async openAll(events: StreamEvent[]): Promise<RunDetail[]> {
    const ids = events.flatMap((event) => (event.type === "run" ? [event.runId] : []));
    return Promise.all(ids.map((id) => this.run(id)));
  }

  async upload(bytes: Uint8Array, name = "invoice.pdf", type = "application/pdf"): Promise<RunDetail> {
    return (await this.openAll(await this.start(fileForm(bytes, name, type))))[0];
  }

  run(id: string): Promise<RunDetail> {
    return this.get(`/api/runs/${id}`);
  }

  /** Answers from a page that was just reloaded, so it shows the newest question. */
  async act(id: string, action: Action): Promise<ActionResult> {
    const { attempts } = await this.run(id);
    return this.post(`/api/runs/${id}/actions`, { action, attempt: attempts.length });
  }

  order(number: string): Promise<OrderView> {
    return this.get(`/api/orders/${number}`);
  }

  async deliver(delivery: DeliveryInput): Promise<DeliveryResult> {
    const { token } = await this.post<DeliveryPreview>("/api/receipts/preview", delivery);
    return this.post("/api/receipts", { ...delivery, token });
  }
}

async function answerOf<T>(response: Response): Promise<T> {
  const body = await response.json();
  expect(response.status, JSON.stringify(body)).toBe(200);
  return body as T;
}

export function fileForm(bytes: Uint8Array, name = "invoice.pdf", type = "application/pdf"): FormData {
  const form = new FormData();
  form.append("file", new File([Buffer.from(bytes)], name, { type }));
  return form;
}

/** A delivery for the only line of a goods order. */
export function delivery(poNumber: string, acceptedQty: number, changes: Partial<DeliveryInput> & { unit?: string; rejectedQty?: number; challanQty?: number | null } = {}): DeliveryInput {
  const { unit = "piece", rejectedQty = 0, challanQty = null, ...rest } = changes;
  return { poNumber, challanNo: null, receivedOn: "2026-12-30", lines: [{ lineNo: 1, unit, challanQty, acceptedQty, rejectedQty }], ...rest };
}
