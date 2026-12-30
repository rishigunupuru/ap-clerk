/** Opens pages in a real browser and answers their API calls from the fixtures. */
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type { StreamEvent } from "../../lib/types";
import type { ActionResult, OrderView, RunDetail, SessionView } from "../../lib/views";

// Playwright is installed on the machine, not in this project.
const { chromium } = createRequire(`${process.cwd()}/`)("playwright");

export const SITE = process.env.SITE ?? "http://localhost:3100";
export const openBrowser = () => chromium.launch({ channel: "chromium" });
export type Browser = Awaited<ReturnType<typeof openBrowser>>;

export const PHONE = { width: 390, height: 844 };
export const LAPTOP = { width: 1440, height: 900 };

/** Opens one page with these answers. `sent` fills up with what the page posts. */
export async function openPage(browser: Browser, path: string, answers: Answers, viewport = LAPTOP) {
  const page = await browser.newPage({ viewport });
  page.setDefaultTimeout(8000);
  const sent = await mockApi(page, answers);
  await page.goto(SITE + path);
  return { page, sent };
}

export interface Answers {
  runs?: Record<string, RunDetail>;
  session?: SessionView;
  action?: ActionResult | { status: number; message: string };
  /** What POST /api/runs streams back, with a wait before each line. */
  stream?: { waitMs: number; event: StreamEvent }[];
  startError?: { status: number; message: string };
  /** Makes loading any invoice fail. */
  loadError?: { status: number; message: string };
  orders?: Record<string, OrderView>;
  /** Answers for one address each, such as "/api/dashboard". A list is used up one answer at a time, and its last one stays. */
  other?: Record<string, Answer | Answer[]>;
}

/** Something to send back, or a refusal. */
type Answer = object | { status: number; message: string };

/** Answers every call to /api and keeps a list of what the page sent. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- there are no Playwright types in this project
export async function mockApi(page: any, answers: Answers) {
  const sent: { url: string; body: string | null }[] = [];

  await page.route("**/api/**", async (route: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const json = (status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (request.method() === "POST") sent.push({ url: path, body: request.postData() });

    const other = answers.other?.[path];
    if (other) {
      const answer = Array.isArray(other) ? (other.length > 1 ? other.shift()! : other[0]) : other;
      return "message" in answer && typeof (answer as { status?: unknown }).status === "number" ? json((answer as { status: number }).status, answer) : json(200, answer);
    }
    if (path.startsWith("/api/orders/")) {
      const order = answers.orders?.[path.split("/")[3]];
      return order ? json(200, order) : json(404, { message: "There is no such order." });
    }
    if (path === "/api/session") return answers.session ? json(200, answers.session) : json(500, { message: "No session." });
    if (path.endsWith("/file")) {
      const file = answers.runs?.[path.split("/")[3]]?.file;
      if (file?.mime === "image/jpeg") return route.fulfill({ status: 200, contentType: file.mime, body: readFileSync("components/home/messy-scan.jpg") });
      const sample = `public/samples/${file?.name}`;
      return route.fulfill({ status: 200, contentType: "application/pdf", body: readFileSync(existsSync(sample) ? sample : "public/samples/DF-2612.pdf") });
    }
    if (path === "/api/runs" && answers.startError) return json(answers.startError.status, answers.startError);
    if (path.endsWith("/actions") || path.endsWith("/recheck")) {
      if (!answers.action) return json(500, { message: "Not expected in this test." });
      return "status" in answers.action ? json(answers.action.status, answers.action) : json(200, answers.action);
    }
    if (answers.loadError) return json(answers.loadError.status, answers.loadError);
    const run = answers.runs?.[path.split("/")[3]];
    return run ? json(200, run) : json(404, { message: "This invoice isn't here." });
  });

  // Playwright can't stream a mocked answer, so the page's own fetch is replaced for this one call.
  if (answers.stream) {
    await page.addInitScript((lines: Answers["stream"]) => {
      const realFetch = window.fetch;
      window.fetch = async (input, init) => {
        if (input !== "/api/runs") return realFetch(input, init);
        const counted = window as { starts?: number };
        counted.starts = (counted.starts ?? 0) + 1;
        Object.assign(window, { sentBody: init?.body });
        const body = new ReadableStream({
          async start(controller) {
            for (const { waitMs, event } of lines!) {
              await new Promise((resolve) => setTimeout(resolve, waitMs));
              controller.enqueue(new TextEncoder().encode(JSON.stringify(event) + "\n"));
            }
            controller.close();
          },
        });
        return new Response(body, { status: 200 });
      };
    }, answers.stream);
  }
  return sent;
}
