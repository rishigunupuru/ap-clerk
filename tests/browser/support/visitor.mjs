/**
 * One visitor in a real browser, using the real site: nothing is mocked. Each visitor has cookies of their own.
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
  /** The person whose turn it is. Every question is on a card with their name. */
  const card = page.getByRole("region", { name: /^For / });

  return {
    page, context, card, problems,
    open: (address) => page.goto(SITE + address),
    press: (name) => page.getByRole("button", { name, exact: typeof name === "string" }).click(),
    follow: (name) => page.getByRole("link", { name }).first().click(),
    see: (text) => page.getByText(text).filter({ visible: true }).first().waitFor(),

    /** Starts an example from the first screen. */
    async example(title) {
      await page.goto(SITE);
      await page.getByRole("button", { name: title }).or(page.getByRole("link", { name: title })).click();
      await page.waitForURL(/\/(runs|orders)\//);
    },
    /** Waits until the invoice on screen has this outcome, and returns the sentence that explains it. */
    async outcome(word) {
      await page.locator('p[role="status"].sr-only', { hasText: new RegExp(`^${word}\\.`) }).waitFor({ state: "attached" });
      return page.getByRole("heading", { level: 1 }).innerText();
    },
    buttons: async () => (await card.getByRole("button").allInnerTexts()).concat(await card.getByRole("link").allInnerTexts()),
    /** Two-person decisions: the first person writes a reason, the second one takes over and agrees. */
    async firstAgrees(button, reason) {
      await card.getByRole("button", { name: button, exact: true }).click();
      await card.getByLabel(`Why "${button}"?`).fill(reason);
      await card.getByRole("button", { name: button, exact: true }).click();
      await page.getByText("A second person has to agree.").waitFor();
    },
    async secondAgrees(button) {
      await card.getByRole("button", { name: /^Continue as Farhan/ }).click();
      await card.getByRole("button", { name: button, exact: true }).click();
    },
    /** What the server says, asked as this visitor. */
    api: async (address) => (await context.request.get(SITE + address)).json(),
    /** Refusals that a test caused on purpose are named here. */
    nothingElseWentWrong(...expected) {
      assert.deepEqual(problems.filter((problem) => !expected.some((one) => problem.includes(one))), []);
    },
  };
}

/** Collects error messages in the console, crashes of a page, and answers that failed. */
export function watch(page) {
  const problems = [];
  const path = (url) => url.replace(SITE, "");
  page.on("console", (message) => { if (message.type() === "error") problems.push(`console: ${message.text()} ${path(message.location().url)}`); });
  page.on("pageerror", (error) => problems.push(`crash: ${error.message}`));
  page.on("response", (response) => { if (response.status() >= 400) problems.push(`${response.status()} ${path(response.url())}`); });
  page.on("requestfailed", (request) => {
    // The browser drops requests it no longer needs when the visitor moves on.
    if (request.failure()?.errorText !== "net::ERR_ABORTED") problems.push(`${request.failure()?.errorText} ${path(request.url())}`);
  });
  return problems;
}
