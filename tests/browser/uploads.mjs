/** A visitor's own files, chosen through the file picker: good ones, wrong ones, and ones that pretend. See examples.mjs for how to run it. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { newVisitor, openBrowser, SITE } from "./support/visitor.mjs";

let browser;
before(async () => { browser = await openBrowser(); });
after(() => browser.close());

const sample = (name) => readFile(new URL(`../../public/samples/${name}`, import.meta.url));

/** Opens the upload window and chooses a file in it. */
async function choose(visitor, name, mimeType, buffer) {
  await visitor.open("/");
  await visitor.press("Upload an invoice");
  await visitor.see(/You have \d+ live readings left/);
  await visitor.main.locator('input[type="file"]').setInputFiles({ name, mimeType, buffer });
}

const paths = (visitor) => new URL(visitor.page.url()).pathname;
const invoicesOf = async (visitor) => (await visitor.api("/api/invoices")).invoices.length;

test("a new PDF is read and approved, and the same file is blocked the second time", async () => {
  const visitor = await newVisitor(browser);
  // An honest invoice from "Try to fool it" is a file that no example uses.
  const started = await visitor.context.request.post(`${SITE}/api/runs`, { data: { fool: {} }, headers: { origin: SITE } });
  const { runId } = JSON.parse((await started.text()).split("\n")[0]);
  const file = await (await visitor.context.request.get(`${SITE}/api/runs/${runId}/file`)).body();
  await visitor.context.request.post(`${SITE}/api/reset`, { headers: { origin: SITE } });

  await choose(visitor, "from my computer.pdf", "application/pdf", file);
  await visitor.page.waitForURL("**/runs/*");
  await visitor.outcome("Approved");
  await visitor.see("from my computer.pdf");
  await visitor.see("Check another invoice");

  await choose(visitor, "another name.pdf", "application/pdf", file);
  await visitor.page.waitForURL("**/runs/*");
  assert.match(await visitor.outcome("Blocked"), /identical file/);
  assert.equal(await invoicesOf(visitor), 11);
  visitor.nothingElseWentWrong();
});

test("the sample in the upload window can be downloaded, is approved, and Reset demo on the overview takes it away again", async () => {
  const visitor = await newVisitor(browser);
  await visitor.open("/");
  await visitor.press("Upload an invoice");
  const [download] = await Promise.all([visitor.page.waitForEvent("download"), visitor.main.getByRole("link", { name: "Download a sample that matches" }).click()]);
  await visitor.main.locator('input[type="file"]').setInputFiles({ name: download.suggestedFilename(), mimeType: "application/pdf", buffer: await readFile(await download.path()) });
  await visitor.page.waitForURL("**/runs/*");
  await visitor.outcome("Approved");
  assert.equal(await invoicesOf(visitor), 10);

  await visitor.open("/");
  await visitor.press("Reset demo");
  await visitor.main.getByRole("dialog").getByRole("button", { name: "Reset demo" }).click();
  await visitor.see("The demo is back at its starting point");
  assert.equal(await invoicesOf(visitor), 9);
  visitor.nothingElseWentWrong();
});

test("a wrong type, an empty file and a 5 MB file are refused before they are sent", async () => {
  const visitor = await newVisitor(browser);
  await choose(visitor, "invoice.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", Buffer.from("PK"));
  await visitor.see("invoice.docx isn't a PDF, JPG or PNG. Choose one of those.");
  await choose(visitor, "empty.pdf", "application/pdf", Buffer.alloc(0));
  await visitor.see("empty.pdf is empty. Choose another file.");
  await choose(visitor, "big.pdf", "application/pdf", Buffer.concat([await sample("DF-2612.pdf"), Buffer.alloc(5 * 1024 * 1024)]));
  await visitor.see("big.pdf is 5.0 MB. The limit is 4 MB.");
  assert.equal(paths(visitor), "/");
  assert.equal(await invoicesOf(visitor), 9);
  visitor.nothingElseWentWrong();
});

test("a text file renamed to .pdf is refused by the server in plain words, and leaves nothing behind", async () => {
  const visitor = await newVisitor(browser);
  await choose(visitor, "notes.pdf", "application/pdf", Buffer.from("Dear Aurora Labs, please pay me."));
  await visitor.see("This file could not be opened as a PDF. It may be damaged. Ask for a new copy.");
  assert.equal(paths(visitor), "/");
  assert.equal(await invoicesOf(visitor), 9);
  visitor.nothingElseWentWrong("400 /api/runs", "status of 400");
});

test("a photo that can't be read says so, approves nothing, and can be tried again", async () => {
  const visitor = await newVisitor(browser);
  await choose(visitor, "photo.jpg", "image/jpeg", await readFile(new URL("../support/messy-scan.jpg", import.meta.url)));
  await visitor.page.waitForURL("**/runs/*");
  await visitor.outcome("Could not finish");
  await visitor.see("Nothing was approved.");
  const picture = visitor.main.getByRole("img", { name: "Page 1 of 1 of the invoice" });
  await picture.waitFor();
  assert.equal(await picture.evaluate((image) => image.decode().then(() => image.naturalWidth > 0)), true);
  const first = visitor.page.url();
  await visitor.press("Try again");
  await visitor.page.waitForURL((url) => url.href !== first);
  await visitor.outcome("Could not finish");
  visitor.nothingElseWentWrong();
});

test("a large photo from a phone is made smaller in the browser, so it can be sent", async () => {
  const visitor = await newVisitor(browser);
  const photo = await visitor.page.evaluate(async () => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 5000, height: 3000 });
    canvas.getContext("2d").fillRect(0, 0, 2500, 3000);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await choose(visitor, "bill.png", "image/png", Buffer.from(photo, "base64"));
  await visitor.page.waitForURL("**/runs/*");
  await visitor.outcome("Could not finish");
  const { file } = await visitor.api(visitor.page.url().replace(/.*\/runs/, "/api/runs"));
  assert.deepEqual([file.name, file.mime], ["bill.jpg", "image/jpeg"]);
  const picture = visitor.main.getByRole("img", { name: "Page 1 of 1 of the invoice" });
  await picture.waitFor();
  assert.deepEqual(await picture.evaluate((image) => image.decode().then(() => [image.naturalWidth, image.naturalHeight])), [2200, 1320]);
  visitor.nothingElseWentWrong();
});
