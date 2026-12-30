/**
 * Every example on the first screen, clicked through to its end on the real site with the real API and database.
 * Only Claude is replaced: TEST_READER=1 gives the true values of our own sample invoices.
 *
 *   npx next build
 *   TEST_READER=1 DATABASE_URL=postgres://clerk:clerk@localhost:5432/clerk npx next start -p 3200
 *   node --test --test-concurrency=1 tests/browser/*.mjs
 */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { newVisitor, openBrowser } from "./support/visitor.mjs";

let browser;
before(async () => { browser = await openBrowser(); });
after(() => browser.close());

test("messy: the order is suggested with its amount, Asha confirms it, and the invoice is approved", async () => {
  const visitor = await newVisitor(browser);
  await visitor.example("Run an example");
  assert.match(await visitor.outcome("Needs review"), /PO-2011 \(Furniture for the meeting room\) is the only open order that fits/);
  await visitor.see("PO-2011 is for ₹76,000 before tax, and this invoice bills ₹76,000.");
  assert.deepEqual(await visitor.buttons(), ["Yes, it's PO-2011", "Reject, ask the supplier for the PO number"]);

  await visitor.press("Yes, it's PO-2011");
  assert.match(await visitor.outcome("Approved for payment"), /₹89,680 .* PO-2011/);
  await visitor.see("Asha confirmed the order is PO-2011.");
  assert.equal(await visitor.card.count(), 0, "nobody is asked anything any more");
  visitor.nothingElseWentWrong();
});

test("delivery: the preview saves nothing, then 10,000 cartons approve two invoices and the third stays held", async () => {
  const visitor = await newVisitor(browser);
  const { page } = visitor;
  await visitor.example(/One delivery, three invoices/);
  await page.getByLabel("You counted").fill("10,000");
  const invoices = page.getByRole("region", { name: "Invoices on this order" }).getByRole("listitem");
  assert.equal(await invoices.filter({ hasText: "Held" }).count(), 3);

  await visitor.press("Check what this changes");
  await visitor.see("If you record this, 2 of 3 invoices move to approved for payment:");
  assert.equal((await visitor.api("/api/orders/PO-2015")).receipts.length, 0);

  await visitor.press("Record 10,000 received");
  await visitor.see("GRN-3101 is recorded. 2 invoices approved for payment, 1 still needs a person.");
  assert.deepEqual((await visitor.api("/api/orders/PO-2015")).invoices.map((one) => [one.invoiceNumber, one.outcome]).sort(),
    [["SBP-801", "approved"], ["SBP-802", "approved"], ["SBP-803", "held"]]);

  await visitor.follow("See what SBP-803 still needs");
  assert.match(await visitor.outcome("Held"), /account ending 0099\. Our record has the account ending 0022/);
  visitor.nothingElseWentWrong();
});

test("short: Ravi records the last 20 chairs, and the invoice he came from is approved", async () => {
  const visitor = await newVisitor(browser);
  await visitor.example(/Billed for more than arrived/);
  assert.equal(await visitor.outcome("Held"), "100 billed, 80 received. 20 chairs haven't arrived.");
  await visitor.follow("Record a delivery");
  await visitor.page.getByLabel("You counted").fill("20");
  await visitor.press("Check what this changes");
  await visitor.press("Record 20 received");
  await visitor.follow("Back to NOS-355");
  await visitor.outcome("Approved for payment");
  await visitor.see(/Ravi recorded delivery GRN-3101/);
  visitor.nothingElseWentWrong();
});

test("bank, a misprint: Asha and Farhan agree, and the money goes to the account on file", async () => {
  const visitor = await newVisitor(browser);
  await visitor.example(/The bank account has changed/);
  await visitor.outcome("Held");
  await visitor.see("Call Sri Balaji Packaging on 040-5550-0222, the number we have on file.");
  const misprint = "Misprint: pay the account on file, ending 0022";

  await visitor.press(misprint);
  await visitor.press(misprint);
  await visitor.see("Write a short reason first.");
  await visitor.press("Go back");
  await visitor.firstAgrees(misprint, "Called them. The old account is right.");
  await visitor.see("Asha's reason: Called them. The old account is right.");
  await visitor.outcome("Held");

  await visitor.secondAgrees(misprint);
  assert.match(await visitor.outcome("Approved for payment"), /to the account on file ending 0022/);
  visitor.nothingElseWentWrong();
});

test("bank, a real change: our record is updated only after the second person agrees", async () => {
  const visitor = await newVisitor(browser);
  await visitor.example(/The bank account has changed/);
  await visitor.firstAgrees("They changed banks: update our record", "Their manager confirmed it on the phone.");
  await visitor.page.reload();
  await visitor.see("Asha agreed");
  assert.equal((await visitor.api(visitor.page.url().replace(/.*\/runs/, "/api/runs"))).vendor.bankAccountEnding, "0022");

  await visitor.secondAgrees("They changed banks: update our record");
  assert.match(await visitor.outcome("Approved for payment"), /to the account on file ending 0099/);
  await visitor.see("Our record for this supplier now has the account ending 0099.");
  visitor.nothingElseWentWrong();
});

test("split: the order is raised by two people, and only by what is missing", async () => {
  const visitor = await newVisitor(browser);
  await visitor.example(/A third invoice that goes over the order/);
  assert.match(await visitor.outcome("Held"), /₹50,000 more than is left on PO-2003/);
  await visitor.firstAgrees("Raise PO-2003 by ₹50,000", "Extra cleaning after the fit-out.");
  assert.equal((await visitor.api("/api/orders/PO-2003")).value, 100_000_000);
  await visitor.secondAgrees("Raise PO-2003 by ₹50,000");
  await visitor.outcome("Approved for payment");
  assert.equal((await visitor.api("/api/orders/PO-2003")).value, 105_000_000);
  visitor.nothingElseWentWrong();
});

test("duplicate: it is blocked, and the only button is Reject", async () => {
  const visitor = await newVisitor(browser);
  await visitor.example(/A bill sent twice, in disguise/);
  assert.equal(await visitor.outcome("Blocked"), "INV 1987 is the same invoice as INV-1987, already approved for payment (₹7,31,600).");
  assert.deepEqual(await visitor.buttons(), ["Reject as a duplicate"]);
  await visitor.press("Reject as a duplicate");
  await visitor.outcome("Rejected");
  assert.equal(await visitor.card.count(), 0);
  visitor.nothingElseWentWrong();
});

test("clean: approved without anyone, and blocked when it is sent again", async () => {
  const visitor = await newVisitor(browser);
  await visitor.example(/Nothing wrong/);
  assert.match(await visitor.outcome("Approved for payment"), /₹1,20,360 to Deccan Fasteners/);
  await visitor.see("17 checks passed");
  const first = visitor.page.url();

  await visitor.press("Send it again");
  await visitor.page.waitForURL((url) => url.href !== first);
  assert.equal(await visitor.outcome("Blocked"), "This is the identical file we already have as DF/2612.");
  visitor.nothingElseWentWrong();
});

test("all seven in one browser, in mixed order, with answers in between", async () => {
  const visitor = await newVisitor(browser);
  const { page } = visitor;
  await visitor.example(/A third invoice that goes over the order/);
  await visitor.firstAgrees("Raise PO-2003 by ₹50,000", "Extra cleaning.");
  const split = page.url();
  await visitor.example(/The bank account has changed/);
  await visitor.outcome("Held");
  await visitor.example("Run an example");
  await visitor.press("Yes, it's PO-2011");
  await visitor.outcome("Approved for payment");
  // Same supplier as "bank", whose open invoice must not change anything here.
  await visitor.example(/One delivery, three invoices/);
  await page.getByLabel("You counted").fill("10000");
  await visitor.press("Check what this changes");
  await visitor.see("2 of 3 invoices move to approved for payment");
  await visitor.press("Record 10,000 received");
  await visitor.see("is recorded.");
  await visitor.example(/Billed for more than arrived/);
  await visitor.outcome("Held");
  await visitor.example(/A bill sent twice, in disguise/);
  await visitor.outcome("Blocked");
  await visitor.example(/Nothing wrong/);
  await visitor.outcome("Approved for payment");
  await page.goto(split);
  await visitor.secondAgrees("Raise PO-2003 by ₹50,000");
  await visitor.outcome("Approved for payment");
  // Starting the delivery example again clears its own invoices and its delivery, and nothing else.
  await visitor.example(/One delivery, three invoices/);
  await visitor.see("Nothing has arrived yet.");

  await visitor.open("/invoices");
  await visitor.see("Needs a person now");
  const { figures, needsYou } = await visitor.api("/api/dashboard");
  assert.deepEqual(needsYou.map((one) => one.invoiceNumber).sort(), ["INV 1987", "NOS-355", "SBP-774", "SBP-801", "SBP-802", "SBP-803"]);
  assert.equal(figures.processed, 9);
  assert.equal(figures.approvedAlone, 1);
  visitor.nothingElseWentWrong();
});
