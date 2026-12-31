/**
 * Every example on the overview, clicked through to each of its ends on the real site with the real API and database.
 * Only Claude is replaced: TEST_READER=1 gives the true values of our own sample invoices.
 *
 *   npx next build
 *   TEST_READER=1 DATABASE_URL=postgres://clerk:clerk@localhost:5432/clerk npx next start -p 3200
 *   node --test --test-concurrency=1 tests/browser/*.mjs
 */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { newVisitor, openBrowser, PHONE } from "./support/visitor.mjs";

let browser;
before(async () => { browser = await openBrowser(); });
after(() => browser.close());

const MESSY = "Run an example";
const DELIVERY = /^One delivery, three invoices/;
const DUPLICATE = /^A bill sent twice/;
const SPLIT = /^An overspent order/;
const SHORT = /^Billed more than received/;
const BANK = /^Changed bank details/;
const CLEAN = /^A clean invoice/;

const outcomesOn = async (visitor, order) => Object.fromEntries((await visitor.api(`/api/orders/${order}`)).invoices.map((one) => [one.invoiceNumber, one.outcome]));

/** Types the count and shows what it would change. Nothing is saved yet. */
async function count(visitor, counted, rejected = "") {
  await visitor.main.getByLabel("You counted").fill(counted);
  await visitor.main.getByLabel("Rejected").fill(rejected);
  await visitor.press("Check what this changes");
  await visitor.see("Nothing is saved yet");
}

/** Records all cartons and lets Asha answer, so SBP-803 waits for Farhan. */
async function askFarhan(visitor) {
  await visitor.open("/orders/PO-2015");
  await count(visitor, "10000");
  await visitor.press("Record 10,000 received");
  await visitor.answer(/^Misprint/, "Called them. The old account is right.");
  await visitor.see("Asha has answered. Farhan must agree too.");
}

const focused = (visitor) => visitor.page.evaluate(() => document.activeElement.textContent);

// ---------------------------------------------------------------- the messy scan

test("messy: the order is suggested with reasons, Asha confirms it, and the invoice is approved", async () => {
  const visitor = await newVisitor(browser);
  await visitor.example(MESSY);
  assert.match(await visitor.outcome("Needs review"), /PO-2011 \(Furniture for the meeting room\) is the only open order that fits/);
  await visitor.see("It is worth ₹76,000 before tax, the same as this invoice.");
  assert.deepEqual(await visitor.card.getByRole("button").allInnerTexts(), ["Yes, it's PO-2011", "Reject, ask the supplier for the PO number"]);

  await visitor.press("Yes, it's PO-2011");
  assert.match(await visitor.outcome("Approved"), /₹89,680 .* PO-2011/);
  await visitor.see("Asha confirmed the order is PO-2011");
  assert.equal(await focused(visitor), "₹89,680 is approved against PO-2011", "the keyboard follows the answer");
  visitor.nothingElseWentWrong();
});

test("messy: a rejected invoice is closed, and still names the order that fitted", async () => {
  const visitor = await newVisitor(browser);
  await visitor.example(MESSY);
  await visitor.press("Reject, ask the supplier for the PO number");
  assert.match(await visitor.outcome("Rejected"), /Asha/);
  await visitor.see("Nothing will be paid on NOS-360.");
  await visitor.see("PO-2011 fits");
  visitor.nothingElseWentWrong();
});

// ---------------------------------------------------------------- one delivery, three invoices

test("delivery: the preview saves nothing, then 10,000 cartons approve two invoices and the third stays held", async () => {
  const visitor = await newVisitor(browser);
  await visitor.example(DELIVERY);
  await visitor.see("Three invoices read and checked at the same time");
  assert.equal(new URL(visitor.page.url()).search, "", "going back or reloading doesn't start it again");
  assert.equal(await visitor.main.getByLabel("You counted").inputValue(), "", "the count is never filled in from the challan");

  await count(visitor, "10,000");
  await visitor.see("If you record it, two of three invoices move to approved for payment.");
  assert.equal((await visitor.api("/api/orders/PO-2015")).receipts.length, 0);

  await visitor.press("Record 10,000 received");
  await visitor.see("Ravi recorded 10,000 cartons received");
  await visitor.see("₹7,56,000 approved for payment, ₹2,52,000 held");
  await visitor.see("SBP-803 is still held.");
  await visitor.main.getByRole("link", { name: "Answer the question" }).click();
  assert.match(await focused(visitor), /^\s*SBP-803 is still held/, "the link jumps to the question");
  assert.deepEqual(await outcomesOn(visitor, "PO-2015"), { "SBP-801": "approved", "SBP-802": "approved", "SBP-803": "held" });
  visitor.nothingElseWentWrong();
});

test("delivery: on a very narrow screen, words that don't fit in a bar are left out and never cut off", async () => {
  const visitor = await newVisitor(browser, { width: 320, height: 800 });
  await visitor.open("/orders/PO-2015");
  await count(visitor, "10,000");
  const amount = visitor.main.locator("[title='Held, ₹2,52,000']").getByText("₹2,52,000");
  await visitor.page.waitForTimeout(700); // the bars grow to their width first
  const isBelowItsLine = await amount.evaluate((words) => words.getBoundingClientRect().top >= words.parentElement.getBoundingClientRect().bottom);
  assert.equal(isBelowItsLine, true, "the amount is hidden as a whole");
  await visitor.see("₹7,56,000 approved for payment, ₹2,52,000 held");
  visitor.nothingElseWentWrong();
});

test("delivery: the third invoice is settled on the same page, and a new bank account settles SBP-774 too", async () => {
  const visitor = await newVisitor(browser);
  await visitor.open("/orders/PO-2015");
  await count(visitor, "10000");
  await visitor.press("Record 10,000 received");
  await visitor.answer(/^They changed banks/, "Their manager confirmed it on the phone.");
  await visitor.see("Asha has answered. Farhan must agree too.");
  assert.equal((await visitor.api("/api/runs/start-delivery-3")).vendor.bankAccountEnding, "0022", "one person can't change our record");

  await visitor.press("Continue as Farhan");
  await visitor.see("This also releases SBP-774, ₹1,00,800.");
  await visitor.press(/^Agree, change our record/);
  await visitor.see("Our record now ends 0099");
  await visitor.see(/was checked again and is now approved for payment/);
  assert.deepEqual(await outcomesOn(visitor, "PO-2015"), { "SBP-801": "approved", "SBP-802": "approved", "SBP-803": "approved" });
  assert.deepEqual(await outcomesOn(visitor, "PO-2005"), { "SBP-774": "approved" });
  visitor.nothingElseWentWrong();
});

test("delivery: fewer cartons than billed, and Ravi says which invoice they came with", async () => {
  const visitor = await newVisitor(browser);
  await visitor.open("/orders/PO-2015");
  await count(visitor, "4,000");
  await visitor.press("Record 4,000 received");
  await visitor.see("Ravi recorded 4,000 cartons received");
  assert.deepEqual(Object.values(await outcomesOn(visitor, "PO-2015")).filter((one) => one === "approved"), [], "it never guesses");
  const question = visitor.main.getByRole("region", { name: "One question for Ravi, stores receiver" });
  await question.getByRole("radio", { name: /SBP-801/ }).check();
  await question.getByRole("button", { name: "Record the answer" }).click();
  await visitor.see(/came with this invoice/);
  assert.equal((await outcomesOn(visitor, "PO-2015"))["SBP-801"], "approved");
  visitor.nothingElseWentWrong();
});

// ---------------------------------------------------------------- billed more than received

test("short: Ravi records the last 20 chairs, and the invoice he came from is approved", async () => {
  const visitor = await newVisitor(browser);
  await visitor.example(SHORT);
  assert.equal(await visitor.outcome("Held"), "Held. 100 billed, 80 received. 20 chairs haven't arrived.");
  await visitor.main.getByRole("radio", { name: "Record a delivery" }).check();
  await visitor.follow("Open the delivery form");
  await count(visitor, "25", "5");
  await visitor.see("If you record it, the invoice moves to approved for payment.");
  await visitor.press("Record 20 received and 5 rejected");
  await visitor.see("Ravi recorded 20 chairs received and 5 rejected");
  await visitor.page.setViewportSize(PHONE); // where the link at the top leads to the orders, not to the invoice
  await visitor.follow("Back to the invoice");
  await visitor.outcome("Approved");
  await visitor.see(/Ravi recorded delivery GRN-3101/);
  visitor.nothingElseWentWrong();
});

test("short: after a credit note, the top of the page shows the amount to pay beside the amount billed", async () => {
  const visitor = await newVisitor(browser);
  await visitor.example(SHORT);
  await visitor.main.getByRole("radio", { name: /^Record a credit note for 20 chairs/ }).check();
  await visitor.main.getByLabel("Credit note number").fill("NOS/CN/12");
  await visitor.press("Record the answer");
  await visitor.see("₹3,96,480 is approved against PO-2004");
  const facts = await visitor.main.locator("dl").first().innerText();
  assert.match(facts.replace(/\s+/g, " "), /^Amount to pay ₹3,96,480 Billed ₹4,95,600 Dated/);
  visitor.nothingElseWentWrong();
});

// ---------------------------------------------------------------- changed bank details

test("bank, a misprint: Asha and Farhan agree, and the money goes to the account in our records", async () => {
  const visitor = await newVisitor(browser);
  await visitor.example(BANK);
  assert.match(await visitor.outcome("Held"), /account ending 0099\. Our record has the account ending 0022/);
  await visitor.see("040-5550-0222");

  await visitor.main.getByRole("radio", { name: /^Misprint/ }).check();
  await visitor.press("Record the answer");
  await visitor.see("Write it down first. Farhan needs it to decide.");
  assert.equal(await visitor.page.evaluate(() => document.activeElement.tagName), "TEXTAREA", "the keyboard goes to what is missing");
  await visitor.answer(/^Misprint/, "Called them. The old account is right.");
  await visitor.see("Asha has answered. Farhan must agree too.");
  await visitor.see("Asha's reason: Called them. The old account is right.");
  await visitor.outcome("Held");

  await visitor.secondPerson(/^Agree, pay the account in our records/);
  assert.match(await visitor.outcome("Approved"), /to the account in our records ending 0022/);
  visitor.nothingElseWentWrong();
});

test("bank, a real change: our record is updated only after the second person agrees, also after a reload", async () => {
  const visitor = await newVisitor(browser);
  await visitor.example(BANK);
  await visitor.answer(/^They changed banks/, "Their manager confirmed it on the phone.");
  await visitor.see("Asha has answered. Farhan must agree too.");
  await visitor.page.reload();
  await visitor.see("Asha has answered. Farhan must agree too.");
  assert.equal((await visitor.api(visitor.page.url().replace(/.*\/runs/, "/api/runs"))).vendor.bankAccountEnding, "0022");

  await visitor.secondPerson(/^Agree, change our record/);
  assert.match(await visitor.outcome("Approved"), /to the account in our records ending 0099/);
  visitor.nothingElseWentWrong();
});

test("bank, a fraud: one person is enough to reject", async () => {
  const visitor = await newVisitor(browser);
  await visitor.example(BANK);
  await visitor.main.getByRole("radio", { name: /^They didn't send this/ }).check();
  await visitor.press("Record the answer");
  assert.match(await visitor.outcome("Rejected"), /suspected fraud/);
  assert.equal((await visitor.api("/api/orders/PO-2005")).approvedValue, 0);
  visitor.nothingElseWentWrong();
});

const DOUBLE_CLICK = ["a double click", (button) => button.dblclick()];
const ENTER_TWICE = ["Enter twice", async (button) => { await button.press("Enter"); await button.page().keyboard.press("Enter"); }];

for (const place of ["order", "invoice"]) {
  for (const [how, press] of [DOUBLE_CLICK, ENTER_TWICE]) {
    test(`bank, on the ${place} page: ${how} on "Continue as Farhan" doesn't also approve the payment`, async () => {
      const visitor = await newVisitor(browser);
      await askFarhan(visitor);
      if (place === "invoice") await visitor.open("/runs/start-delivery-3");
      await press(visitor.main.getByRole("button", { name: "Continue as Farhan" }));
      await visitor.see("Do you agree with Asha?");
      if (how === "Enter twice") assert.equal(await focused(visitor), "This is not the bank account in our records", "the keyboard goes to the headline, never to an answer");
      await visitor.page.waitForTimeout(1000);
      assert.equal((await visitor.api("/api/runs/start-delivery-3")).outcome, "held");

      await visitor.press(/^Agree, pay the account in our records/);
      await visitor.see(/^Payment goes to the account ending 0022|^₹2,52,000 is approved against PO-2015/);
      assert.equal((await visitor.api("/api/runs/start-delivery-3")).outcome, "approved", "pressing it on purpose works");
      visitor.nothingElseWentWrong();
    });
  }
}

// ---------------------------------------------------------------- an overspent order

test("split: the order is raised by two people, and only by what is missing", async () => {
  const visitor = await newVisitor(browser);
  await visitor.example(SPLIT);
  assert.match(await visitor.outcome("Held"), /₹50,000 more than is left on PO-2003/);
  await visitor.answer("Raise PO-2003 by ₹50,000", "Extra cleaning after the fit-out.");
  await visitor.see("Divya has answered. Farhan must agree too.");
  assert.equal((await visitor.api("/api/orders/PO-2003")).value, 100_000_000);
  await visitor.secondPerson("Agree, raise it by ₹50,000");
  await visitor.outcome("Approved");
  assert.equal((await visitor.api("/api/orders/PO-2003")).value, 105_000_000);
  visitor.nothingElseWentWrong();
});

test("split: the finance lead can say no, and the order stays as it was", async () => {
  const visitor = await newVisitor(browser);
  await visitor.example(SPLIT);
  await visitor.answer("Raise PO-2003 by ₹50,000", "Extra cleaning after the fit-out.");
  await visitor.secondPerson("Reject, it's over the order");
  assert.match(await visitor.outcome("Rejected"), /Farhan/);
  assert.equal((await visitor.api("/api/orders/PO-2003")).value, 100_000_000);
  visitor.nothingElseWentWrong();
});

// ---------------------------------------------------------------- a duplicate, and nothing wrong

test("duplicate: it is blocked beside the original, and it can only be rejected", async () => {
  const visitor = await newVisitor(browser);
  await visitor.example(DUPLICATE);
  assert.equal(await visitor.outcome("Blocked"), "Blocked. INV 1987 is the same invoice as INV-1987, already approved for payment (₹7,31,600).");
  await visitor.see("Approved 12 Dec 2026");
  assert.equal(await visitor.main.getByRole("button", { name: /approve|agree/i }).count(), 0);
  await visitor.press("Reject as a duplicate");
  await visitor.outcome("Rejected");
  await visitor.see("Stopped here");
  visitor.nothingElseWentWrong();
});

test("clean: approved without anyone, and blocked when it is sent again", async () => {
  const visitor = await newVisitor(browser);
  await visitor.example(CLEAN);
  assert.match(await visitor.outcome("Approved"), /₹1,20,360 to Deccan Fasteners/);
  await visitor.see("No one was asked");
  const first = visitor.page.url();

  await visitor.press("Send it again");
  await visitor.page.waitForURL((url) => url.href !== first);
  assert.equal(await visitor.outcome("Blocked"), "Blocked. This is the identical file we already have as DF/2612.");
  visitor.nothingElseWentWrong();
});

test("the buttons lead through all seven examples", async () => {
  const visitor = await newVisitor(browser);
  await visitor.example(MESSY);
  await visitor.press("Yes, it's PO-2011");
  await visitor.press("Next example: one delivery, three invoices");
  await visitor.page.waitForURL("**/orders/PO-2015*");
  await visitor.see("Three invoices read and checked at the same time");
  // Two examples end on the page of their order.
  await askFarhan(visitor);
  await visitor.secondPerson(/^Agree, pay the account in our records/);
  await visitor.press("Next example: a bill sent twice");
  await visitor.page.waitForURL("**/runs/*");
  await visitor.open("/orders/PO-2004");
  await count(visitor, "20");
  await visitor.press("Record 20 received");
  await visitor.press("Next example: changed bank details");
  await visitor.page.waitForURL("**/runs/*");
  for (const [title, next] of [[DUPLICATE, "Next example: an overspent order"], [CLEAN, "Next example: messy scan with no PO number"]]) {
    await visitor.example(title);
    const address = visitor.page.url();
    await visitor.press(next);
    await visitor.page.waitForURL((url) => url.href !== address);
  }
  await visitor.outcome("Needs review");
  const old = visitor.page.url();
  await visitor.press("Run again");
  await visitor.page.waitForURL((url) => url.href !== old);
  await visitor.outcome("Needs review");
  visitor.nothingElseWentWrong();
});

test("all seven in one browser, in mixed order, with answers in between", async () => {
  const visitor = await newVisitor(browser);
  const { page } = visitor;
  await visitor.example(SPLIT);
  await visitor.answer("Raise PO-2003 by ₹50,000", "Extra cleaning.");
  await visitor.see("Divya has answered. Farhan must agree too.");
  const split = page.url();
  await visitor.example(BANK);
  await visitor.outcome("Held");
  await visitor.example(MESSY);
  await visitor.press("Yes, it's PO-2011");
  await visitor.outcome("Approved");
  // Same supplier as "bank", whose open invoice must not change anything here.
  await visitor.example(DELIVERY);
  await count(visitor, "10000");
  await visitor.press("Record 10,000 received");
  await visitor.see("Ravi recorded 10,000 cartons received");
  await visitor.example(SHORT);
  await visitor.outcome("Held");
  await visitor.example(DUPLICATE);
  await visitor.outcome("Blocked");
  await visitor.example(CLEAN);
  await visitor.outcome("Approved");
  await page.goto(split);
  await visitor.secondPerson("Agree, raise it by ₹50,000");
  await visitor.outcome("Approved");
  // Starting the delivery example again clears its own invoices and its delivery, and nothing else.
  await visitor.example(DELIVERY);
  await visitor.see("Three invoices read and checked at the same time");
  assert.equal((await visitor.api("/api/orders/PO-2015")).receipts.length, 0);

  const { invoices, needsPerson, approvedWithoutHelp } = await visitor.api("/api/dashboard");
  assert.deepEqual(invoices.filter((one) => one.waitingFor).map((one) => one.invoiceNumber).sort(), ["NOS-355", "SBP-774", "SBP-801", "SBP-802", "SBP-803"]);
  assert.deepEqual([invoices.length, needsPerson.count, approvedWithoutHelp.count], [9, 5, 1]);
  visitor.nothingElseWentWrong();
});
