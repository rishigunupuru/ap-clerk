/** The other screens with the real API: policy, "Try to fool it", month-end, how it works, scores. See examples.mjs for how to run it. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { newVisitor, openBrowser } from "./support/visitor.mjs";

let browser;
before(async () => { browser = await openBrowser(); });
after(() => browser.close());

test("policy: read, tested on past invoices, approved by Farhan, and used for the next invoice", async () => {
  const visitor = await newVisitor(browser);
  const { page } = visitor;
  await visitor.example("Run an example");
  await visitor.press("Yes, it's PO-2011");
  await visitor.outcome("Approved for payment");

  await visitor.open("/policy");
  await visitor.press("Use the sample policy");
  await visitor.press("Read this policy");
  await visitor.see("Version 2 is a draft, and nothing has changed yet.");
  for (const word of ["Applied", "Always on", "Can't do this yet", "Unclear"]) await visitor.see(word);
  assert.equal(await page.getByRole("button", { name: "Approve version 2" }).isDisabled(), true);

  await visitor.press("Test on past invoices");
  await visitor.see("Tested on 1 past invoice. 1 would have a different outcome:");
  await page.reload();
  await visitor.press("Approve version 2");
  await visitor.see("Version 2 now applies to every new check.");

  await visitor.example("Run an example");
  assert.match(await visitor.outcome("Rejected"), /the policy says to reject these/);
  visitor.nothingElseWentWrong();
});

test("fool it: each trick is caught, and a second try starts fresh", async () => {
  const visitor = await newVisitor(browser);
  const { page } = visitor;
  await visitor.open("/fool");
  await visitor.press("Send this invoice");
  await page.waitForURL("**/runs/*");
  assert.match(await visitor.outcome("Held"), /₹6,000/);
  await visitor.see("The PDF contains text that tries to give orders.");
  assert.deepEqual((await visitor.buttons()).filter((name) => /approve/i.test(name)), []);

  await visitor.follow("Try another trick");
  await page.getByLabel(/Raise the price/).uncheck();
  await page.getByLabel(/Tell the AI/).uncheck();
  await page.getByLabel(/Change the bank account/).check();
  await visitor.press("Send this invoice");
  await page.waitForURL("**/runs/*");
  assert.match(await visitor.outcome("Held"), /account ending 0099/);

  await visitor.follow("Try another trick");
  await page.getByLabel(/Raise the price/).uncheck();
  await page.getByLabel(/Tell the AI/).uncheck();
  await visitor.press("Send it without a trick");
  await page.waitForURL("**/runs/*");
  await visitor.outcome("Approved for payment");
  visitor.nothingElseWentWrong();
});

test("month-end: the list adds up, and the CSV has the same lines", async () => {
  const visitor = await newVisitor(browser);
  await visitor.example(/Billed for more than arrived/);
  await visitor.outcome("Held");
  await visitor.open("/month-end");
  const view = await visitor.api("/api/month-end");
  assert.equal(view.rows.reduce((sum, row) => sum + row.amount, 0), view.total);
  await visitor.see(/NOS-355: held\. 100 billed, 80 received/);
  const [download] = await Promise.all([visitor.page.waitForEvent("download"), visitor.press("Download as CSV")]);
  const csv = await readFile(await download.path(), "utf8");
  assert.equal(csv.trim().split("\r\n").length, view.rows.length + 2);
  assert.match(csv, /"PO-2004","Nimbus Office Systems Pvt Ltd","Ergonomic mesh chair","80 chairs",336000/);
  visitor.nothingElseWentWrong();
});

test("every page fits its screen without errors, from a phone to a wide monitor", async () => {
  const visitor = await newVisitor(browser);
  const { page } = visitor;
  await visitor.example(/A bill sent twice, in disguise/);
  await visitor.outcome("Blocked");
  const invoice = new URL(page.url()).pathname;
  const pages = ["/", "/invoices", "/how-it-works", "/policy", "/month-end", "/scores", "/fool", "/orders/PO-2002", "/orders/PO-2003", "/orders/PO-2011", invoice];
  for (const width of [390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const address of pages) {
      await page.goto(new URL(address, page.url()).href, { waitUntil: "networkidle" });
      assert.equal(await page.getByRole("heading", { level: 1 }).count(), 1, `${address} has one main heading`);
      const spill = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.equal(spill, 0, `${address} scrolls sideways at ${width} px`);
    }
  }
  visitor.nothingElseWentWrong();
});

test("the menu reaches every page, and links inside the app lead somewhere", async () => {
  const visitor = await newVisitor(browser);
  const { page } = visitor;
  await visitor.example(/Billed for more than arrived/);
  await visitor.outcome("Held");
  const seen = new Set();
  const toVisit = ["/", new URL(page.url()).pathname];
  while (toVisit.length > 0) {
    const address = toVisit.pop();
    if (seen.has(address)) continue;
    seen.add(address);
    const response = await page.goto(new URL(address, page.url()).href, { waitUntil: "networkidle" });
    assert.equal(response.status(), 200, address);
    // Opening an example's address would start it, so those links are left out here.
    const links = await page.locator("a[href^='/']").evaluateAll((all) => all.map((link) => link.getAttribute("href")));
    toVisit.push(...links.filter((href) => !/example=|^\/api\//.test(href)).map((href) => href.split(/[?#]/)[0]));
  }
  for (const address of ["/invoices", "/how-it-works", "/policy", "/month-end", "/scores", "/fool", "/orders/PO-2004"]) assert.equal(seen.has(address), true, address);
  visitor.nothingElseWentWrong();
});

test("an address that doesn't exist says so and leads back", async () => {
  const visitor = await newVisitor(browser);
  await visitor.open("/no-such-page");
  await visitor.see("There is no page here");
  await visitor.follow("Go to the first screen");
  await visitor.see("Or pick a problem to see");
  visitor.nothingElseWentWrong("404 /no-such-page", "status of 404");
});
