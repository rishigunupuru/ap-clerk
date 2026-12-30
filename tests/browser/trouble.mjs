/** What a visitor sees when the server is slow, fails or says no. The real answers are changed on their way to the browser. See examples.mjs for how to run it. */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { newVisitor, openBrowser } from "./support/visitor.mjs";

let browser;
before(async () => { browser = await openBrowser(); });
after(() => browser.close());

/** The next calls to this address fail with this message. Returns a function that ends it. */
async function fail(visitor, address, status, message) {
  const answer = (route) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify({ message }) });
  await visitor.page.route(address, answer);
  return () => visitor.page.unroute(address, answer);
}

const DOWN = "Something went wrong on our side. Try again.";

for (const [name, page, address, loaded] of [
  ["overview", "/", "**/api/dashboard", /NOS-360/],
  ["invoice list", "/invoices", "**/api/invoices?*", /NOS-360/],
  ["invoice page", "/runs/start-messy", "**/api/runs/start-messy", "Yes, it's PO-2011"],
  ["order list", "/orders", "**/api/orders", "PO-2015"],
  ["order page", "/orders/PO-2015", "**/api/orders/PO-2015", "Record a delivery"],
  ["month-end draft", "/month-end", "**/api/month-end", "Suggested journal entry"],
  ["policy page", "/policy", "**/api/policy", "Settings that apply now"],
]) {
  test(`when the ${name} can't be loaded, it says so, and trying again loads it`, async () => {
    const visitor = await newVisitor(browser);
    const recover = await fail(visitor, address, 500, DOWN);
    await visitor.open(page);
    await visitor.see(DOWN);
    await recover();
    await visitor.press("Try again");
    await visitor.see(loaded);
    visitor.nothingElseWentWrong("500 /api/", "status of 500");
  });
}

test("while the finished invoice is still on its way, the last step is shown and not the first one", async () => {
  const visitor = await newVisitor(browser);
  let letGo;
  const isHeld = new Promise((resolve) => { letGo = resolve; });
  await visitor.page.route(/\/api\/runs\/[^/]+$/, async (route) => {
    const response = await route.fetch();
    if ((await response.json()).state === "finished") await isHeld;
    await route.fulfill({ response });
  });
  await visitor.example("Run an example");
  await visitor.see("Step 7 of 7");
  await visitor.see("All seven steps are done");
  assert.equal(await visitor.main.getByText("Opening the file").count(), 0);
  letGo();
  await visitor.outcome("Needs review");
  visitor.nothingElseWentWrong();
});

test("when starting is refused, the reason is shown and the button works again", async () => {
  const visitor = await newVisitor(browser);
  await fail(visitor, "**/api/runs", 429, "You have used all 15 readings.");
  await visitor.open("/");
  await visitor.press("Run an example");
  await visitor.see("You have used all 15 readings.");
  assert.equal(await visitor.main.getByRole("button", { name: "Run an example" }).isEnabled(), true);
  await visitor.open("/orders/PO-2015?example=delivery");
  await visitor.see("The example couldn't be started");
  await visitor.see("SBP-801");
});

test("when an answer is refused, the message is shown and nothing is lost", async () => {
  const visitor = await newVisitor(browser);
  const recover = await fail(visitor, "**/actions", 409, "PO-2011 was used by another invoice a moment ago.");
  await visitor.open("/runs/start-messy");
  await visitor.press("Yes, it's PO-2011");
  await visitor.see("PO-2011 was used by another invoice a moment ago.");
  await recover();
  await visitor.press("Yes, it's PO-2011");
  await visitor.outcome("Approved");
});

test("when the order changed after the preview, nothing is saved and the new result is shown", async () => {
  const visitor = await newVisitor(browser);
  await visitor.open("/orders/PO-2015");
  await visitor.main.getByLabel("You counted").fill("10,000");
  await visitor.press("Check what this changes");
  await visitor.see("two of three invoices move to approved for payment");
  // Meanwhile, Asha rejects the third one in another tab.
  const oldTab = await visitor.context.newPage();
  await oldTab.goto(visitor.page.url().replace("orders/PO-2015", "runs/start-delivery-3"));
  await oldTab.getByRole("radio", { name: /^They didn't send this/ }).check();
  await oldTab.getByRole("button", { name: "Record the answer" }).click();
  await oldTab.getByText("Rejected as suspected fraud").or(oldTab.getByText("Nothing will be paid on SBP-803.")).first().waitFor();

  await visitor.press("Record 10,000 received");
  await visitor.see("This order changed while you were looking at it");
  assert.equal((await visitor.api("/api/orders/PO-2015")).receipts.length, 0);
  await visitor.press("Record 10,000 received");
  await visitor.see("Ravi recorded 10,000 cartons received");
  visitor.nothingElseWentWrong("409 /api/receipts", "status of 409");
});

test("while live reading is paused, uploads are off and the window says why", async () => {
  const visitor = await newVisitor(browser);
  await visitor.page.route("**/api/session", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), liveReading: false, readingsLeft: 0, message: "Live reading is paused. The examples still work." } });
  });
  await visitor.open("/");
  await visitor.press("Upload an invoice");
  await visitor.see("Uploads are paused");
  await visitor.see("Live reading is paused. The examples still work.");
  assert.equal(await visitor.main.locator('input[type="file"]').isDisabled(), true);
  visitor.nothingElseWentWrong();
});

test("when the connection drops, the page says so and keeps what was typed", async () => {
  const visitor = await newVisitor(browser);
  await visitor.open("/runs/start-bank");
  await visitor.main.getByRole("radio", { name: /^Misprint/ }).check();
  await visitor.main.locator("form textarea").fill("Called them.");
  await visitor.context.setOffline(true);
  await visitor.press("Record the answer");
  await visitor.see("Couldn't reach the server. Check your connection and try again.");
  await visitor.context.setOffline(false);
  assert.equal(await visitor.main.locator("form textarea").inputValue(), "Called them.");
  await visitor.press("Record the answer");
  await visitor.see("Asha has answered. Farhan must agree too.");
});
