/** Several visitors, several tabs, and people who reload, go back, click twice or leave halfway. See examples.mjs for how to run it. */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { holdDecisions } from "./support/hold.mjs";
import { newVisitor, openBrowser, SITE, watch } from "./support/visitor.mjs";

let browser;
before(async () => { browser = await openBrowser(); });
after(() => browser.close());

const RECORDED = "Ravi recorded 10,000 cartons received";

test("two visitors at the same moment never touch each other's work", async () => {
  const [one, other] = await Promise.all([newVisitor(browser), newVisitor(browser)]);
  await Promise.all([one, other].map((visitor) => visitor.example(/^One delivery, three invoices/)));
  await Promise.all([one, other].map((visitor) => visitor.see("Record a delivery")));

  await one.main.getByLabel("You counted").fill("10,000");
  await one.press("Check what this changes");
  await one.press("Record 10,000 received");
  await one.see(RECORDED);
  await other.page.reload();
  await other.see("None yet");
  assert.deepEqual((await other.api("/api/orders/PO-2015")).invoices.map((run) => run.outcome), ["held", "held", "held"]);

  const [mine] = (await one.api("/api/orders/PO-2015")).invoices;
  await other.open(`/runs/${mine.id}`);
  await other.see("This invoice isn't here any more");
  one.nothingElseWentWrong();
  other.nothingElseWentWrong(`404 /api/runs/${mine.id}`, "status of 404");
});

test("reloading while an invoice is being checked picks up where it was", async (t) => {
  const visitor = await newVisitor(browser);
  await visitor.open("/");
  await visitor.see(/NOS-360/);
  const letGo = await holdDecisions(t);
  await visitor.press("Run an example");
  await visitor.page.waitForURL("**/runs/*");
  await visitor.see("Fixed rules are checking the invoice");
  await visitor.page.reload();
  await visitor.see("Step 3 of 7");
  await letGo();
  await visitor.outcome("Needs review");
  visitor.nothingElseWentWrong();
});

test("reloading halfway through the delivery example shows all three invoices and finishes", async (t) => {
  const visitor = await newVisitor(browser);
  await visitor.open("/invoices");
  await visitor.see(/NOS-360/);
  const letGo = await holdDecisions(t);
  await visitor.open("/orders/PO-2015?example=delivery");
  await visitor.see("Claude is reading three invoices at the same time");
  await visitor.page.waitForFunction(() => document.querySelectorAll('main [aria-label="Three invoices for one order"] ul > li').length === 3);
  await visitor.page.reload();
  await visitor.see("Claude is reading three invoices at the same time");
  await letGo();
  await visitor.see("Record a delivery");
  assert.equal((await visitor.api("/api/orders/PO-2015")).invoices.length, 3, "the example was not started a second time");
  visitor.nothingElseWentWrong();
});

test("closing the page halfway doesn't stop the work", async (t) => {
  const visitor = await newVisitor(browser);
  await visitor.open("/");
  await visitor.see(/NOS-360/);
  const letGo = await holdDecisions(t);
  await visitor.press("Run an example");
  await visitor.page.waitForURL("**/runs/*");
  const address = visitor.page.url();
  await visitor.page.close();
  await letGo();
  const page = await visitor.context.newPage();
  await page.goto(address);
  await page.getByRole("button", { name: "Yes, it's PO-2011" }).waitFor();
});

test("the back button goes back, and never sends an invoice again", async () => {
  const visitor = await newVisitor(browser);
  const { page } = visitor;
  await visitor.example(/^Billed more than received/);
  await visitor.outcome("Held");
  await visitor.main.getByRole("radio", { name: "Record a delivery" }).check();
  await visitor.follow("Open the delivery form");
  await page.waitForURL("**/orders/PO-2004?*");
  await page.goBack();
  await visitor.outcome("Held");
  await page.goBack();
  await visitor.see("Guided examples");
  await page.goForward();
  await visitor.outcome("Held");

  await visitor.example(/^One delivery, three invoices/);
  await visitor.see("Record a delivery");
  await visitor.follow("SBP-801");
  await visitor.outcome("Held");
  await page.goBack();
  await visitor.see("Record a delivery");
  assert.equal((await visitor.api("/api/invoices")).invoices.length, 9);
  visitor.nothingElseWentWrong();
});

test("clicking twice starts one invoice, records one delivery and gives one answer", async () => {
  const visitor = await newVisitor(browser);
  const posts = [];
  visitor.page.on("request", (request) => { if (request.method() === "POST") posts.push(new URL(request.url()).pathname); });
  await visitor.open("/");
  await visitor.main.getByRole("button", { name: "Run an example" }).dblclick();
  await visitor.page.waitForURL("**/runs/*");
  await visitor.main.getByRole("button", { name: "Yes, it's PO-2011" }).dblclick();
  await visitor.outcome("Approved");

  await visitor.open("/orders/PO-2015");
  await visitor.main.getByLabel("You counted").fill("10000");
  await visitor.main.getByRole("button", { name: "Check what this changes" }).click();
  await visitor.main.getByRole("button", { name: "Record 10,000 received" }).dblclick();
  await visitor.see(RECORDED);
  assert.deepEqual(posts.map((path) => path.replace(/runs\/.*\//, "runs/…/")), ["/api/runs", "/api/runs/…/actions", "/api/receipts/preview", "/api/receipts"]);
  assert.equal((await visitor.api("/api/orders/PO-2015")).receipts.length, 1);
  visitor.nothingElseWentWrong();
});

test("an answer from an old tab is refused, and can't count as the second person", async () => {
  const visitor = await newVisitor(browser);
  await visitor.open("/runs/start-bank");
  await visitor.outcome("Held");
  const oldTab = await visitor.context.newPage();
  const problems = watch(oldTab);
  await oldTab.goto(visitor.page.url());
  await oldTab.getByRole("radio", { name: /^Misprint/ }).check();
  await oldTab.locator("form textarea").fill("Written in the old tab.");

  await visitor.answer(/^Misprint/, "Called them.");
  await visitor.see("Asha has answered. Farhan must agree too.");
  await oldTab.getByRole("button", { name: "Record the answer" }).click();
  await oldTab.getByText("This invoice has changed since you opened the page.").waitFor();
  const { outcome, acting } = await visitor.api("/api/runs/start-bank");
  assert.deepEqual([outcome, acting.name], ["held", "Farhan"]);
  assert.equal(problems.some((problem) => problem.startsWith("409")), true);
  visitor.nothingElseWentWrong();
});

test("the main path works with the keyboard alone", async () => {
  const visitor = await newVisitor(browser);
  const { page } = visitor;
  const { keyboard } = page;
  /** Presses Tab until this is focused, and checks that the focus can be seen. */
  async function tabTo(name) {
    for (let i = 0; i < 60; i++) {
      await keyboard.press("Tab");
      const [text, outline] = await page.evaluate(() => {
        const element = document.activeElement;
        return [element.labels?.[0]?.innerText ?? element.getAttribute("aria-label") ?? element.innerText ?? "", getComputedStyle(element).outlineStyle];
      });
      if (!text.startsWith(name)) continue;
      assert.notEqual(outline, "none", `${name} shows its focus`);
      return;
    }
    assert.fail(`Tab never reaches "${name}"`);
  }

  await visitor.open("/");
  await keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement.innerText), "Skip to the content");
  await keyboard.press("Enter");
  await tabTo("Run an example");
  await keyboard.press("Enter");
  await page.waitForURL("**/runs/*");
  await visitor.outcome("Needs review");
  await tabTo("Yes, it's PO-2011");
  await keyboard.press("Enter");
  await visitor.outcome("Approved");
  await tabTo("Next example");
  await keyboard.press("Enter");
  await page.waitForURL("**/orders/PO-2015*");
  await visitor.see("Record a delivery");
  await tabTo("You counted");
  await keyboard.type("10000");
  await keyboard.press("Enter");
  await visitor.see("Nothing is saved yet");
  await tabTo("Record 10,000 received");
  await keyboard.press("Enter");
  await visitor.see(RECORDED);

  await keyboard.press("/");
  await keyboard.type("nimbus");
  await keyboard.press("Enter");
  await page.waitForURL("**/invoices?search=nimbus");
  await visitor.see("2 results");
  visitor.nothingElseWentWrong();
});

test("resetting the demo asks first, then brings everything back to the start", async () => {
  const visitor = await newVisitor(browser);
  await visitor.open("/runs/start-messy");
  await visitor.press("Yes, it's PO-2011");
  await visitor.outcome("Approved");
  await visitor.open("/invoices");
  await visitor.press("Reset demo");
  const dialog = visitor.page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Keep my work" }).click();
  assert.equal((await visitor.api("/api/session")).needsPerson, 6);
  await visitor.press("Reset demo");
  await dialog.getByRole("button", { name: "Reset demo" }).click();
  await visitor.see("The demo is back at its starting point");
  assert.equal((await visitor.api("/api/session")).needsPerson, 7);
  await visitor.open("/runs/start-messy");
  await visitor.outcome("Needs review");
  visitor.nothingElseWentWrong();
});

test("resetting while an invoice is being checked ends quietly", async (t) => {
  const visitor = await newVisitor(browser);
  await visitor.open("/");
  await visitor.see(/NOS-360/);
  const letGo = await holdDecisions(t);
  await visitor.press("Run an example");
  await visitor.page.waitForURL("**/runs/*");
  const reset = visitor.context.request.post(`${SITE}/api/reset`, { headers: { origin: SITE } });
  await letGo();
  assert.equal((await reset).status(), 200);
  assert.equal((await visitor.api("/api/invoices")).invoices.length, 9);
});
