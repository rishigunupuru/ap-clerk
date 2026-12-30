/**
 * Clicks through the first screen and the invoice page in a real browser, with made-up server answers.
 * Start the site with "npx next dev -p 3100", then run "npx tsx --test tests/ui/screens.ts".
 */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { BANK, BANK_SECOND, CLEAN, FAILED, MESSY, MESSY_APPROVED_RESULT, RUNS, SESSION, SESSION_PAUSED, SHORT, TRICKY, running, stagesAt } from "./fixtures";
import { mockApi, openBrowser, openPage, PHONE, SITE, type Answers, type Browser } from "./mock-api";

let browser: Browser;
before(async () => { browser = await openBrowser(); });
after(() => browser.close());
const open = (path: string, answers: Answers, viewport?: typeof PHONE) => openPage(browser, path, answers, viewport);

test("the first screen works even when the API doesn't", async () => {
  const { page } = await open("/", {});
  await page.getByRole("button", { name: "Run an example" }).waitFor();
  assert.equal(await page.getByRole("heading", { level: 1 }).count(), 1);
  assert.equal(await page.getByRole("listitem").filter({ hasText: "The bank account has changed" }).count(), 1);
  assert.equal(await page.getByRole("link", { name: /One delivery, three invoices/ }).getAttribute("href"), "/orders/PO-2015?example=delivery");
});

test("running the example moves to its page at once and shows all seven stages as they finish", async () => {
  const runs = { messy: running(0) };
  const stage = (done: number, waitMs: number) => stagesAt(done).slice(Math.max(0, done - 1), done + 1)
    .map((one, i) => ({ waitMs: i === 0 ? waitMs : 0, event: { type: "stage" as const, runId: "messy", stage: one } }));
  const { page } = await open("/", {
    session: SESSION, runs,
    stream: [
      { waitMs: 0, event: { type: "run", runId: "messy", fileName: "NOS-360-scan.pdf", index: 0, count: 1 } },
      ...stage(0, 0), ...stage(1, 1500), ...stage(4, 1500),
      { waitMs: 2000, event: { type: "done", runId: "messy", state: "finished", outcome: "needs_review", sentence: MESSY.sentence } },
    ],
  });
  await page.getByRole("button", { name: "Run an example" }).click();
  await page.waitForURL("**/runs/messy");
  await page.getByText("Checking NOS-360-scan.pdf").waitFor();
  const stages = page.locator("ol > li");
  assert.equal(await stages.count(), 7);
  assert.match(await page.evaluate(() => (window as unknown as { sentBody: string }).sentBody), /^{"example":"messy"}$/);
  await page.getByText("1 of 7 steps done").waitFor();
  assert.match(await stages.nth(1).innerText(), /Read the invoice[\s\S]*Working/);
  assert.match(await stages.nth(6).innerText(), /Decide and route[\s\S]*Waiting/);

  runs.messy = MESSY;
  await page.getByText("Is this invoice for PO-2011, furniture for the meeting room?").waitFor();
  assert.equal(await page.locator('p[role="status"].sr-only').innerText(), `Needs review. ${MESSY.sentence}`);
});

test("a run that is still going after a reload finishes by itself", async () => {
  const runs = { messy: running(3) };
  const { page } = await open("/runs/messy", { runs });
  await page.getByText("3 of 7 steps done").waitFor();
  runs.messy = MESSY;
  await page.getByRole("button", { name: "Yes, it's PO-2011" }).waitFor();
});

test("when starting fails, the reason is shown and the button works again", async () => {
  const { page } = await open("/", { startError: { status: 429, message: "You have used all 15 readings." } });
  await page.getByRole("button", { name: "Run an example" }).click();
  await page.getByRole("alert").getByText("You have used all 15 readings.").waitFor();
  assert.equal(await page.getByRole("button", { name: "Run an example" }).isEnabled(), true);
});

test("answering the question shows the new outcome, what changed and the other invoice that moved", async () => {
  const { page, sent } = await open("/runs/messy", { runs: { messy: MESSY }, action: MESSY_APPROVED_RESULT });
  await page.getByRole("button", { name: "Yes, it's PO-2011" }).click();
  await page.getByText("What changed").waitFor();
  assert.deepEqual(JSON.parse(sent[0].body!), { action: { type: "confirm_po", poNumber: "PO-2011" } });
  await page.getByText("No longer a problem: Missing PO number.").waitFor();
  assert.equal(await page.getByRole("link", { name: "NOS-361" }).getAttribute("href"), "/runs/other");
  assert.match(await page.evaluate(() => document.activeElement?.textContent), /Approved for payment: ₹89,680/);
});

test("a choice that needs a reason can't be sent without one", async () => {
  const { page, sent } = await open("/runs/bank", { runs: { bank: BANK }, action: { run: { ...BANK_SECOND, attempts: BANK.attempts }, alsoChanged: [] } });
  await page.getByRole("button", { name: "No, pay the account on file" }).click();
  await page.getByRole("button", { name: "No, pay the account on file" }).click();
  await page.getByText("Write a short reason first.").waitFor();
  assert.equal(sent.length, 0);
  await page.getByRole("textbox").fill("Called the number on file.");
  await page.getByRole("button", { name: "No, pay the account on file" }).click();
  await page.getByText("Asha agreed").waitFor();
  assert.deepEqual(JSON.parse(sent[0].body!), { action: { type: "bank_misprint", reason: "Called the number on file." } });

  assert.equal(await page.getByRole("button", { name: "Agree, pay the account on file" }).count(), 0);
  await page.getByRole("button", { name: "Continue as Farhan, finance lead" }).click();
  await page.getByRole("button", { name: "Agree, pay the account on file" }).waitFor();
});

test("a value the rules left empty is typed by the person", async () => {
  const { page, sent } = await open("/runs/tricky", { runs: { tricky: TRICKY }, action: { run: CLEAN, alsoChanged: [] } });
  await page.getByRole("button", { name: "Type the total" }).click();
  await page.getByLabel("What does the invoice say?").fill("1,25,080.00");
  await page.getByRole("button", { name: "Save and check again" }).click();
  await page.getByText("Nothing stopped it").waitFor();
  assert.deepEqual(JSON.parse(sent[0].body!), { action: { type: "correct_field", field: "total", value: "1,25,080.00" } });
});

test("when an action is refused, the message is shown and the buttons still work", async () => {
  const { page } = await open("/runs/messy", { runs: { messy: MESSY }, action: { status: 409, message: "PO-2011 was used by another invoice a moment ago." } });
  await page.getByRole("button", { name: "Yes, it's PO-2011" }).click();
  await page.getByText("PO-2011 was used by another invoice a moment ago.").waitFor();
  assert.equal(await page.getByRole("button", { name: "Yes, it's PO-2011" }).isEnabled(), true);
});

test("a missing delivery is recorded on the order's page", async () => {
  const { page } = await open("/runs/short", { runs: { short: SHORT } });
  assert.equal(await page.getByRole("link", { name: "Record a delivery" }).getAttribute("href"), "/orders/PO-2004?invoice=short");
  await page.getByText("20 pieces billed but not received.").waitFor();
});

test("sending an example again asks the server for a repeat", async () => {
  const { page, sent } = await open("/runs/clean", { runs: { clean: CLEAN }, startError: { status: 500, message: "Stopped here for the test." } });
  await page.getByRole("button", { name: "Send it again" }).click();
  await page.getByText("Stopped here for the test.").waitFor();
  assert.deepEqual(JSON.parse(sent[0].body!), { example: "clean", again: true });
});

test("a run that could not finish can be tried again: only the checks if the reading was saved", async () => {
  const withReading = { ...FAILED, reading: CLEAN.reading };
  const { page, sent } = await open("/runs/failed", { runs: { failed: withReading }, action: { run: CLEAN, alsoChanged: [] } });
  await page.getByText("Nothing was approved.").waitFor();
  await page.getByRole("button", { name: "Try again" }).click();
  await page.getByText("Nothing stopped it").waitFor();
  assert.deepEqual(sent.map((one) => one.url), ["/api/runs/failed/recheck"]);
});

test("an uploaded invoice that was never read is sent again as a file", async () => {
  const upload = { ...FAILED, exampleKey: null };
  const { page, sent } = await open("/runs/failed", { runs: { failed: upload }, startError: { status: 500, message: "Stopped here for the test." } });
  await page.getByRole("button", { name: "Try again" }).click();
  await page.getByText("Stopped here for the test.").waitFor();
  assert.match(sent[0].body!, /filename="DF-2612.pdf"/);
});

test("if one of three invoices failed, only that file is sent again", async () => {
  const { page, sent } = await open("/runs/failed", { runs: { failed: { ...FAILED, exampleKey: "delivery" } }, startError: { status: 500, message: "Stopped here for the test." } });
  await page.getByRole("button", { name: "Try again" }).click();
  await page.getByText("Stopped here for the test.").waitFor();
  assert.match(sent[0].body!, /filename="DF-2612.pdf"/);
});

test("an invoice that no longer exists says so", async () => {
  const { page } = await open("/runs/gone", {});
  await page.getByText("This invoice isn't here any more").waitFor();
});

test("when an invoice can't be loaded, trying again loads it", async () => {
  const answers: Answers = { runs: { messy: MESSY }, loadError: { status: 500, message: "The database didn't answer." } };
  const { page } = await open("/runs/messy", answers);
  await page.getByText("The database didn't answer.").waitFor();
  answers.loadError = undefined;
  await page.getByRole("button", { name: "Try again" }).click();
  await page.getByRole("button", { name: "Yes, it's PO-2011" }).waitFor();
});

test("a photo is shown as a picture", async () => {
  const photo = { ...MESSY, file: { ...MESSY.file, name: "bill.jpg", mime: "image/jpeg" } };
  const { page } = await open("/runs/messy", { runs: { messy: photo } });
  const picture = page.getByRole("img", { name: "The invoice, bill.jpg" });
  await picture.waitFor();
  assert.ok(await picture.evaluate((img: HTMLImageElement) => img.decode().then(() => img.naturalWidth)) > 0);
});

test("files that can't be used are refused before they are sent", async () => {
  const { page, sent } = await open("/", { session: SESSION });
  const input = page.locator('input[type="file"]');
  await input.setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
  await page.getByText("notes.txt isn't a PDF, JPG or PNG.").waitFor();
  await input.setInputFiles({ name: "big.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(5 * 1024 * 1024) });
  await page.getByText("big.pdf is 5.0 MB. The limit is 4 MB.").waitFor();
  assert.equal(sent.length, 0);
});

test("a big photo is made smaller before it is sent", async () => {
  const { page } = await open("/", { session: SESSION, runs: { photo: running(0) }, stream: [{ waitMs: 0, event: { type: "run", runId: "photo", fileName: "bill.jpg", index: 0, count: 1 } }] });
  await page.evaluate(async () => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 5000, height: 3000 });
    canvas.getContext("2d")!.fillRect(0, 0, 2500, 3000);
    const blob = await new Promise<Blob>((resolve) => canvas.toBlob((made) => resolve(made!)));
    const transfer = new DataTransfer();
    transfer.items.add(new File([blob], "bill.png", { type: "image/png" }));
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    input.files = transfer.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.waitForURL("**/runs/photo");
  const size = await page.evaluate(async () => {
    const file = (window as unknown as { sentBody: FormData }).sentBody.get("file") as File;
    const image = await createImageBitmap(file);
    return [file.name, image.width, image.height];
  });
  assert.deepEqual(size, ["bill.jpg", 2200, 1320]);
});

test("uploads are off while live reading is paused, and the page says why", async () => {
  const { page } = await open("/", { session: SESSION_PAUSED });
  await page.getByText("Live reading is paused").waitFor();
  assert.equal(await page.locator('input[type="file"]').isDisabled(), true);
  assert.equal(await page.getByRole("button", { name: "Run an example" }).isEnabled(), true);
});

test("on a phone the question comes first and the invoice is behind a button", async () => {
  const { page } = await open("/runs/messy", { runs: { messy: MESSY } }, PHONE);
  const show = page.getByRole("button", { name: "Show the invoice" });
  const top = async (locator: typeof show) => (await locator.boundingBox())!.y;
  assert.ok(await top(page.getByRole("button", { name: "Yes, it's PO-2011" })) < await top(show));
  assert.ok(await top(show) < await top(page.getByRole("heading", { name: "Checks" })));
  assert.equal(await page.locator("object").isVisible(), false);
  await show.click();
  assert.equal(await page.locator("object").isVisible(), true);
});

test("the More menu works from the keyboard", async () => {
  const { page } = await open("/", {});
  await page.getByRole("button", { name: "More", exact: true }).focus();
  await page.keyboard.press("Enter");
  await page.getByRole("link", { name: "Policy" }).waitFor();
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), "Policy");
  await page.keyboard.press("Escape");
  assert.equal(await page.getByRole("link", { name: "Policy" }).count(), 0);
});

for (const width of [390, 1024, 1440]) {
  test(`nothing scrolls sideways and nothing fails in the console at ${width} px`, async () => {
    for (const path of ["/", ...Object.keys(RUNS).map((id) => `/runs/${id}`)]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const errors: string[] = [];
      page.on("pageerror", (error: Error) => errors.push(error.message));
      page.on("console", (message: { type(): string; text(): string }) => { if (message.type() === "error") errors.push(message.text()); });
      await mockApi(page, { runs: RUNS, session: SESSION });
      await page.goto(SITE + path);
      await page.getByRole("heading", { level: 1 }).waitFor();
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.equal(extra, 0, `${path} is ${extra} px too wide`);
      assert.deepEqual(errors, [], path);
      await page.close();
    }
  });
}
