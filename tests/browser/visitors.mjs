/** Several visitors, several tabs, and people who reload, go back or leave halfway. See examples.mjs for how to run it. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { holdPolicy, holdSupplier } from "./support/hold.mjs";
import { newVisitor, openBrowser, SITE, watch } from "./support/visitor.mjs";

let browser;
before(async () => { browser = await openBrowser(); });
after(() => browser.close());

test("two visitors at the same moment never touch each other's work", async () => {
  const [one, other] = await Promise.all([newVisitor(browser), newVisitor(browser)]);
  await Promise.all([one, other].map((visitor) => visitor.example(/One delivery, three invoices/)));
  await Promise.all([one, other].map((visitor) => visitor.see("What arrived for PO-2015?")));

  await one.page.getByLabel("You counted").fill("10,000");
  await one.press("Check what this changes");
  await one.press("Record 10,000 received");
  await one.see("is recorded.");
  await other.page.reload();
  await other.see("Nothing has arrived yet.");
  assert.deepEqual((await other.api("/api/orders/PO-2015")).invoices.map((run) => run.outcome), ["held", "held", "held"]);

  const [mine] = (await one.api("/api/dashboard")).needsYou;
  await other.open(`/runs/${mine.id}`);
  await other.see("This invoice isn't here any more");
  one.nothingElseWentWrong();
  other.nothingElseWentWrong(`404 /api/runs/${mine.id}`, "status of 404");
});

test("reloading while an invoice is being checked picks up where it was", async () => {
  const visitor = await newVisitor(browser);
  await visitor.open("/");
  await visitor.see(/live readings left/);
  const letGo = await holdSupplier(visitor, "DEC");
  const buffer = await readFile(new URL("../../public/samples/DF-2612.pdf", import.meta.url));
  await visitor.page.locator('input[type="file"]').setInputFiles({ name: "DF-2612.pdf", mimeType: "application/pdf", buffer });
  await visitor.page.waitForURL("**/runs/*");
  await visitor.see("2 of 7 steps done");
  await visitor.page.reload();
  await visitor.see("Checking DF-2612.pdf");
  await visitor.see("2 of 7 steps done");
  await letGo();
  await visitor.outcome("Approved for payment");
  visitor.nothingElseWentWrong();
});

test("reloading the order page halfway through the delivery example shows all three invoices and finishes", async () => {
  const visitor = await newVisitor(browser);
  await visitor.open("/invoices");
  await visitor.see("You haven't checked an invoice yet");
  const letGo = await holdPolicy();
  await visitor.open("/orders/PO-2015?example=delivery");
  await visitor.see("Step 3 of 7: Check the reading");
  await visitor.page.reload();
  const invoices = visitor.page.getByRole("region", { name: "Invoices on this order" }).getByRole("listitem");
  await invoices.nth(2).waitFor();
  assert.equal(await invoices.filter({ hasText: "Working" }).count(), 3);
  await letGo();
  await visitor.see("What arrived for PO-2015?");
  assert.equal(await invoices.filter({ hasText: "Held" }).count(), 3, "the example was not started a second time");
  visitor.nothingElseWentWrong();
});

test("closing the page halfway doesn't stop the work", async () => {
  const visitor = await newVisitor(browser);
  await visitor.open("/");
  await visitor.see(/live readings left/);
  const letGo = await holdSupplier(visitor, "DEC");
  const buffer = await readFile(new URL("../../public/samples/DF-2612.pdf", import.meta.url));
  await visitor.page.locator('input[type="file"]').setInputFiles({ name: "DF-2612.pdf", mimeType: "application/pdf", buffer });
  await visitor.page.waitForURL("**/runs/*");
  await visitor.page.close();
  await letGo();
  const page = await visitor.context.newPage();
  await page.goto(`${SITE}/invoices`);
  await page.getByRole("table", { name: "Past runs" }).getByText("DF/2612").waitFor();
  await page.getByRole("link", { name: "DF/2612" }).click();
  await page.getByRole("heading", { name: /₹1,20,360 to Deccan Fasteners/ }).waitFor();
});

test("the back button goes back, and never sends an invoice again", async () => {
  const visitor = await newVisitor(browser);
  const { page } = visitor;
  await visitor.example(/Billed for more than arrived/);
  await visitor.outcome("Held");
  await visitor.follow("Record a delivery");
  await visitor.see("What arrived for PO-2004?");
  await page.goBack();
  await visitor.outcome("Held");
  await page.goBack();
  await visitor.see("Or pick a problem to see");
  await page.goForward();
  await visitor.outcome("Held");

  await visitor.example(/One delivery, three invoices/);
  await visitor.see("What arrived for PO-2015?");
  await visitor.follow("SBP-801");
  await visitor.outcome("Held");
  await page.goBack();
  await visitor.see("What arrived for PO-2015?");
  assert.equal((await visitor.api("/api/dashboard")).figures.processed, 4);
  visitor.nothingElseWentWrong();
});

test("an answer from an old tab is refused, and can't count as the second person", async () => {
  const visitor = await newVisitor(browser);
  await visitor.example(/The bank account has changed/);
  await visitor.outcome("Held");
  const misprint = "Misprint: pay the account on file, ending 0022";
  const oldTab = await visitor.context.newPage();
  const problems = watch(oldTab);
  await oldTab.goto(visitor.page.url());
  await oldTab.getByRole("button", { name: misprint }).click();
  await oldTab.getByLabel(`Why "${misprint}"?`).fill("Written in the old tab.");

  await visitor.firstAgrees(misprint, "Called them.");
  await oldTab.getByRole("button", { name: misprint }).click();
  await oldTab.getByText("This invoice has changed since you opened the page.").waitFor();
  assert.equal((await visitor.api("/api/dashboard")).needsYou[0].waitingFor.name, "Farhan");
  assert.equal(problems.some((problem) => problem.startsWith("409")), true);
  visitor.nothingElseWentWrong();
});

test("resetting the demo asks first, then brings everything back to the start", async () => {
  const visitor = await newVisitor(browser);
  await visitor.example(/Nothing wrong/);
  await visitor.outcome("Approved for payment");
  await visitor.open("/invoices");
  await visitor.press("Reset demo");
  await visitor.press("Keep everything");
  await visitor.press("Reset demo");
  await visitor.press("Yes, reset the demo");
  await visitor.see("The demo is back at its starting point.");
  await visitor.see("You haven't checked an invoice yet");
  await visitor.example(/Nothing wrong/);
  await visitor.outcome("Approved for payment");
  visitor.nothingElseWentWrong();
});

test("resetting while an invoice is being checked ends quietly", async () => {
  const visitor = await newVisitor(browser);
  await visitor.open("/");
  await visitor.see(/live readings left/);
  const letGo = await holdPolicy();
  const buffer = await readFile(new URL("../../public/samples/DF-2612.pdf", import.meta.url));
  await visitor.page.locator('input[type="file"]').setInputFiles({ name: "DF-2612.pdf", mimeType: "application/pdf", buffer });
  await visitor.page.waitForURL("**/runs/*");
  const reset = visitor.context.request.post(`${SITE}/api/reset`, { headers: { origin: SITE } });
  await letGo();
  assert.equal((await reset).status(), 200);
  await visitor.open("/invoices");
  await visitor.see("You haven't checked an invoice yet");
});
