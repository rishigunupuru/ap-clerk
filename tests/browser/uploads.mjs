/** A visitor's own files, chosen through the file picker: good ones, wrong ones, and ones that pretend. See examples.mjs for how to run it. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { newVisitor, openBrowser } from "./support/visitor.mjs";

let browser;
before(async () => { browser = await openBrowser(); });
after(() => browser.close());

const sample = (name) => readFile(new URL(`../../public/samples/${name}`, import.meta.url));

async function choose(visitor, name, mimeType, buffer) {
  await visitor.open("/");
  await visitor.see(/You have \d+ live readings left/);
  await visitor.page.locator('input[type="file"]').setInputFiles({ name, mimeType, buffer });
}

test("a PDF is read and approved, and the same file is blocked the second time", async () => {
  const visitor = await newVisitor(browser);
  await choose(visitor, "from my computer.pdf", "application/pdf", await sample("DF-2612.pdf"));
  await visitor.page.waitForURL("**/runs/*");
  await visitor.outcome("Approved for payment");
  await visitor.see("from my computer.pdf, 1 page");
  await visitor.see("Check another invoice");

  await choose(visitor, "another name.pdf", "application/pdf", await sample("DF-2612.pdf"));
  await visitor.page.waitForURL("**/runs/*");
  assert.match(await visitor.outcome("Blocked"), /identical file/);
  visitor.nothingElseWentWrong();
});

test("a file that isn't a PDF or a picture is refused before it is sent", async () => {
  const visitor = await newVisitor(browser);
  await choose(visitor, "invoice.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", Buffer.from("PK"));
  await visitor.see("invoice.docx isn't a PDF, JPG or PNG. Choose one of those.");
  await choose(visitor, "empty.pdf", "application/pdf", Buffer.alloc(0));
  await visitor.see("empty.pdf is empty. Choose another file.");
  assert.equal(new URL(visitor.page.url()).pathname, "/");
  visitor.nothingElseWentWrong();
});

test("a 5 MB file is refused before it is sent", async () => {
  const visitor = await newVisitor(browser);
  await choose(visitor, "big.pdf", "application/pdf", Buffer.concat([await sample("DF-2612.pdf"), Buffer.alloc(5 * 1024 * 1024)]));
  await visitor.see("big.pdf is 5.0 MB. The limit is 4 MB.");
  visitor.nothingElseWentWrong();
});

test("a text file renamed to .pdf is refused by the server in plain words, and leaves nothing behind", async () => {
  const visitor = await newVisitor(browser);
  await choose(visitor, "notes.pdf", "application/pdf", Buffer.from("Dear Aurora Labs, please pay me."));
  await visitor.page.getByRole("alert").filter({ hasText: /PDF/ }).waitFor();
  assert.equal(new URL(visitor.page.url()).pathname, "/");
  assert.equal((await visitor.api("/api/dashboard")).figures.processed, 0);
  assert.deepEqual((await visitor.api("/api/dashboard")).past.filter((run) => !run.isHistory), []);
  visitor.nothingElseWentWrong("400 /api/runs", "status of 400");
});

test("a photo that can't be read says so, approves nothing, and can be tried again", async () => {
  const visitor = await newVisitor(browser);
  const photo = await readFile(new URL("../../components/home/messy-scan.jpg", import.meta.url));
  await choose(visitor, "photo.jpg", "image/jpeg", photo);
  await visitor.page.waitForURL("**/runs/*");
  await visitor.outcome("Could not finish");
  await visitor.see("Nothing was approved.");
  assert.equal(await visitor.page.getByRole("img", { name: "The invoice, photo.jpg" }).evaluate((image) => image.naturalWidth > 0), true);
  const first = visitor.page.url();
  await visitor.press("Try again");
  await visitor.page.waitForURL((url) => url.href !== first);
  await visitor.outcome("Could not finish");
  visitor.nothingElseWentWrong();
});
