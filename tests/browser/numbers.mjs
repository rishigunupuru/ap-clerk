/** Reads the numbers off the screens, the way a careful reviewer would, and checks that they agree with each other. See examples.mjs for how to run it. */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { newVisitor, openBrowser } from "./support/visitor.mjs";

let browser;
before(async () => { browser = await openBrowser(); });
after(() => browser.close());

/** "₹12,61,400" -> 1261400 */
const rupees = (text) => Number(/₹([\d,]+)/.exec(text)?.[1].replaceAll(",", "") ?? 0);
const add = (numbers) => numbers.reduce((sum, number) => sum + number, 0);

/** The key figures of a page, by label. */
const figuresOn = (visitor) => visitor.main.locator("dl").first().locator("> div").evaluateAll((all) =>
  Object.fromEntries(all.map((one) => [one.querySelector("dt").textContent, one.querySelector("dd").textContent.trim()])));

/** Every row of a table, as the texts of its cells. */
const rowsOf = (visitor, table) => visitor.main.getByRole("table", { name: table, exact: true }).locator("tbody tr").evaluateAll((rows) =>
  rows.map((row) => [...row.cells].map((cell) => cell.innerText.trim())));

async function load(visitor, address) {
  await visitor.page.goto(new URL(address, visitor.page.url()).href, { waitUntil: "networkidle" });
}

/** The invoices as the overview lists them. Also checks the figures and charts around that list. */
async function readOverview(visitor) {
  await load(visitor, "/");
  const figures = await figuresOn(visitor);
  const invoices = (await rowsOf(visitor, "Invoices")).map(([supplier, amount, happened, waitingFor, status]) => {
    const [, number] = /\n(.+?), \d/.exec(supplier);
    return { supplier: supplier.split("\n")[0], number, amount: rupees(amount), happened: happened.split("\n")[0], waitingFor: waitingFor.split("\n").at(-1), status };
  });
  const by = (...statuses) => invoices.filter((one) => statuses.includes(one.status));
  const total = (some) => add(some.map((one) => one.amount));
  const waiting = by("Held", "Needs review");

  assert.equal(Number(figures["Needs a person"]), waiting.length);
  assert.equal(rupees(figures["Amount held"]), total(by("Held")));
  assert.equal(figures["Approved without help"].replace(/^\d+/, ""), ` of ${invoices.length}`);
  assert.equal(await visitor.page.getByRole("navigation", { name: "Work" }).getByRole("link", { name: /^Invoices/ }).innerText().then((text) => Number(/\d+/.exec(text)?.[0] ?? 0)), waiting.length, "the sidebar");

  const texts = (title) => visitor.main.locator("section", { has: visitor.page.getByRole("heading", { name: title, exact: true }) }).last().innerText();
  const held = await texts("Money held by reason");
  assert.equal(add([...held.matchAll(/₹[\d,]+/g)].map(([text]) => rupees(text))), total(by("Held")));
  const outcomes = await texts("Invoices by outcome");
  assert.equal(add([...outcomes.matchAll(/₹[\d,]+/g)].map(([text]) => rupees(text))), total(invoices));
  const people = await texts("Who it waits for");
  assert.equal(add([...people.matchAll(/₹[\d,]+/g)].map(([text]) => rupees(text))), total(waiting));
  for (const name of new Set(waiting.map((one) => one.waitingFor))) assert.match(people, new RegExp(name));
  return { invoices, timeSaved: figures["Time saved, up to"] };
}

async function checkEverywhere(visitor) {
  const { invoices, timeSaved } = await readOverview(visitor);

  await load(visitor, "/invoices");
  const listed = await rowsOf(visitor, "Invoices");
  assert.equal(listed.length, invoices.length);
  const open = [];
  for (const { supplier, number, amount, happened, waitingFor, status } of invoices) {
    const row = listed.find(([first]) => first.split("\n")[1] === number);
    assert.deepEqual([row[0].split("\n")[0], rupees(row[2]), row[3].split("\n")[0], row[4].split("\n").at(-1), row[6]], [supplier, amount, happened, waitingFor, status], number);
    open.push({ number, amount, status, time: row[5].split(",")[0], order: row[1].split("\n")[1] });
  }

  // Each invoice's own page.
  const links = await visitor.main.locator("a.row-link").evaluateAll((all) => all.map((link) => link.getAttribute("href")));
  for (const [i, address] of links.entries()) {
    await load(visitor, address);
    const { number, amount, status, time } = open.find((one) => listed[i][0].endsWith(one.number));
    const header = await visitor.main.locator("h1").locator("xpath=../..").innerText();
    assert.match(header, new RegExp(`, ${number}\n`));
    assert.equal(rupees(header), amount, number);
    assert.ok(header.includes(`\n${status}\n`), `${number} is ${status} on its own page`);
    assert.equal(/Checked in\s+(.+)/.exec(header)[1].toLowerCase(), time.toLowerCase(), number);
  }

  // The order list, and each order that an invoice waits on.
  await load(visitor, "/orders");
  const orders = await rowsOf(visitor, "Purchase orders");
  for (const [order, , , received, , waiting] of orders) {
    const number = order.split("\n")[0];
    const mine = open.filter((one) => one.order === number && ["Held", "Needs review"].includes(one.status));
    if (!/confirm/.test(waiting)) assert.equal(rupees(waiting), add(mine.map((one) => one.amount)), number);
    if (mine.length === 0) continue;
    await load(visitor, `/orders/${number}`);
    const rows = await rowsOf(visitor, "Invoices on this order");
    for (const one of mine) {
      const row = rows.find(([first]) => first.startsWith(one.number));
      assert.ok(row?.some((cell) => rupees(cell) === one.amount) && row.at(-1) === one.status, `${one.number} on ${number}`);
    }
    if (!/₹/.test(received)) assert.ok((await visitor.main.innerText()).includes(received.replace(/^0 of .*/s, "None yet").split(" of ")[0]), `${number}: ${received}`);
  }

  // Month-end: every line, both sides of the entry, and why each line isn't approved.
  await load(visitor, "/month-end");
  const figures = await figuresOn(visitor);
  const lines = await rowsOf(visitor, "What the entry is based on");
  const entry = await visitor.main.getByRole("table", { name: "Suggested journal entry" }).locator("tfoot").innerText();
  const all = add(lines.map((line) => rupees(line[4])));
  assert.equal(rupees(figures["Total to accrue"]), all);
  assert.equal(rupees(figures["Invoice is stuck"]) + rupees(figures["No open invoice"]), all);
  assert.deepEqual([...entry.matchAll(/₹[\d,]+/g)].map(([text]) => rupees(text)), [all, all]);
  for (const [, , , why] of lines) {
    const [, number, status] = /^(\S+(?: \d+)?): (held|needs review|blocked|rejected)/.exec(why) ?? [];
    if (number) assert.equal(open.find((one) => one.number === number).status.toLowerCase(), status, number);
  }

  await load(visitor, "/time-saved");
  const demo = await visitor.main.locator("section", { has: visitor.page.getByRole("heading", { name: "The invoices in this demo" }) }).innerText();
  assert.match(demo, new RegExp(`Invoices checked\\s+${invoices.length}\\s`));
  assert.ok(demo.includes(`Up to ${timeSaved} of`), `${timeSaved} saved, the same as on the overview`);
  return invoices;
}

const statuses = (invoices) => Object.fromEntries(invoices.map((one) => [one.number, one.status]));

test("the same numbers on every screen: at the start, after a delivery, and after some answers", async () => {
  const visitor = await newVisitor(browser);
  await visitor.open("/");
  assert.deepEqual(statuses(await checkEverywhere(visitor)), {
    "NOS-360": "Needs review", "NOS-355": "Held", "CFS/083": "Held", "SBP-801": "Held", "SBP-802": "Held", "SBP-803": "Held",
    "SBP-774": "Held", "INV 1987": "Blocked", "DF/2612": "Approved",
  });

  await visitor.open("/orders/PO-2015");
  await visitor.main.getByLabel("You counted").fill("10,000");
  await visitor.press("Check what this changes");
  await visitor.press("Record 10,000 received");
  await visitor.see("Ravi recorded 10,000 cartons received");
  const delivered = statuses(await checkEverywhere(visitor));
  assert.deepEqual([delivered["SBP-801"], delivered["SBP-802"], delivered["SBP-803"]], ["Approved", "Approved", "Held"]);

  await visitor.open("/runs/start-messy");
  await visitor.press("Yes, it's PO-2011");
  await visitor.outcome("Approved");
  await visitor.open("/runs/start-duplicate");
  await visitor.press("Reject as a duplicate");
  await visitor.outcome("Rejected");
  await visitor.open("/runs/start-split");
  await visitor.answer("Raise PO-2003 by ₹50,000", "Extra cleaning.");
  await visitor.secondPerson("Agree, raise it by ₹50,000");
  await visitor.outcome("Approved");
  const answered = statuses(await checkEverywhere(visitor));
  assert.deepEqual([answered["NOS-360"], answered["INV 1987"], answered["CFS/083"]], ["Approved", "Rejected", "Approved"]);
  visitor.nothingElseWentWrong();
});
