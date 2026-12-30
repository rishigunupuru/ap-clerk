/**
 * One visitor in a real browser, using the real site. Each visitor has cookies of their own, so a private copy of the demo.
 * Everything that goes wrong in the background is collected, so a test can end by checking that nothing did.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";

// Playwright is installed on the machine, not in this project.
const { chromium } = createRequire(import.meta.url)("playwright");

export const SITE = process.env.SITE ?? "http://localhost:3200";
export const LAPTOP = { width: 1440, height: 900 };
export const PHONE = { width: 390, height: 844 };
export const openBrowser = () => chromium.launch({ channel: "chromium" });

export async function newVisitor(browser, viewport = LAPTOP) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const problems = watch(page);
  const main = page.getByRole("main");
  /** The coloured card with the question or the result. */
  const card = main.getByRole("region", { name: /^(One question for|Waiting for|Approved|Blocked|Rejected)/ });

  return {
    page, context, main, card, problems,
    open: (address) => page.goto(SITE + address),
    press: (name) => main.getByRole("button", { name, exact: typeof name === "string" }).click(),
    follow: (name) => main.getByRole("link", { name }).first().click(),
    see: (text) => main.getByText(text).filter({ visible: true }).first().waitFor(),

    /** Starts an example from the overview. */
    async example(title) {
      await page.goto(SITE);
      await main.getByRole("button", { name: title }).or(main.getByRole("link", { name: title })).first().click();
      await page.waitForURL(/\/(runs|orders)\//);
    },
    /** Waits until the invoice on screen has this outcome, and returns the sentence that explains it. */
    async outcome(word) {
      const announced = main.locator("> p[role=status]", { hasText: new RegExp(`^${word}`) });
      await announced.waitFor({ state: "attached" });
      return announced.textContent();
    },
    /** Chooses an answer that needs a reason, and records it. */
    async answer(label, reason) {
      await main.getByRole("radio", { name: label }).check();
      await main.locator("form textarea").fill(reason);
      await main.getByRole("button", { name: "Record the answer" }).click();
    },
    /** The second person takes over on purpose, then agrees or rejects. */
    async secondPerson(button) {
      await main.getByRole("button", { name: "Continue as Farhan" }).click();
      await main.getByRole("button", { name: button }).click();
    },
    /** What the server says, asked as this visitor. */
    api: async (address) => (await context.request.get(SITE + address)).json(),
    /** Refusals that a test caused on purpose are named here. */
    nothingElseWentWrong(...expected) {
      assert.deepEqual(problems.filter((problem) => !expected.some((one) => problem.includes(one))), []);
    },
  };
}

/** Collects messages in the console, crashes of a page, and answers that failed. */
export function watch(page) {
  const problems = [];
  const path = (url) => url.replace(SITE, "");
  page.on("console", (message) => { if (["error", "warning"].includes(message.type())) problems.push(`console: ${message.text()} ${path(message.location().url)}`); });
  page.on("pageerror", (error) => problems.push(`crash: ${error.message}`));
  page.on("response", (response) => { if (response.status() >= 400) problems.push(`${response.status()} ${path(response.url())}`); });
  page.on("requestfailed", (request) => {
    // The browser drops requests it no longer needs when the visitor moves on.
    if (request.failure()?.errorText !== "net::ERR_ABORTED") problems.push(`${request.failure()?.errorText} ${path(request.url())}`);
  });
  return problems;
}
