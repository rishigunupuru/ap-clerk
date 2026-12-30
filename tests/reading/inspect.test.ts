import { expect, test } from "vitest";
import { inspectFile } from "../../lib/reading";
import { endlessPdf, PNG, scanPdf, textPdf } from "./helpers";

/** One blank page, saved with the password "secret". */
const LOCKED_PDF = "JVBERi0xLjMKJeLjz9MKMSAwIG9iago8PAovUHJvZHVjZXIgPDZkMWI1MDBmNDQ+Cj4+CmVuZG9iagoyIDAgb2JqCjw8Ci9UeXBlIC9QYWdlcwovQ291bnQgMQovS2lkcyBbIDQgMCBSIF0KPj4KZW5kb2JqCjMgMCBvYmoKPDwKL1R5cGUgL0NhdGFsb2cKL1BhZ2VzIDIgMCBSCj4+CmVuZG9iago0IDAgb2JqCjw8Ci9UeXBlIC9QYWdlCi9SZXNvdXJjZXMgPDwKPj4KL01lZGlhQm94IFsgMC4wIDAuMCAxMDAgMTAwIF0KL1BhcmVudCAyIDAgUgo+PgplbmRvYmoKNSAwIG9iago8PAovViAyCi9SIDMKL0xlbmd0aCAxMjgKL1AgNDI5NDk2NzI5MgovRmlsdGVyIC9TdGFuZGFyZAovTyA8MGRiNTg1NWZjNTMyNjU2OWU3NjU5MDZjYWY2NGU0NDI5YTRjMjBkNmU5OTZmZGVmOTYzZTliNTA4MGY5ZTA4Mz4KL1UgPDQ3NmIwNjhiYzQ0ZTIwMWNlNmQ1YWM2YjNmY2RiMDJlMjhiZjRlNWU0ZTc1OGE0MTY0MDA0ZTU2ZmZmYTAxMDg+Cj4+CmVuZG9iagp4cmVmCjAgNgowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwMTUgMDAwMDAgbiAKMDAwMDAwMDA1OSAwMDAwMCBuIAowMDAwMDAwMTE4IDAwMDAwIG4gCjAwMDAwMDAxNjcgMDAwMDAgbiAKMDAwMDAwMDI2MSAwMDAwMCBuIAp0cmFpbGVyCjw8Ci9TaXplIDYKL1Jvb3QgMyAwIFIKL0luZm8gMSAwIFIKL0lEIFsgPDMwMzkzNTMzMzE2NjYzMzg2MTM3MzAzMTYzMzczMDYyMzc2MzM3MzIzMzMwMzAzNjM4MzUzNjMyMzYzODY0NjM+IDwzMDM5MzUzMzMxNjY2MzM4NjEzNzMwMzE2MzM3MzA2MjM3NjMzNzMyMzMzMDMwMzYzODM1MzYzMjM2Mzg2NDYzPiBdCi9FbmNyeXB0IDUgMCBSCj4+CnN0YXJ0eHJlZgo0NzYKJSVFT0YK";

test("a digital PDF keeps its text and the file is left untouched", async () => {
  const bytes = await textPdf();
  const size = bytes.length;
  const info = await inspectFile(bytes, "application/pdf");
  expect(info).toMatchObject({ pages: 1, isScan: false });
  expect(info.text[0]).toContain("Invoice No. DF/2612");
  expect(bytes.length).toBe(size);
});

test("a blank page behind a digital invoice doesn't make it a scan", async () => {
  expect(await inspectFile(await textPdf(undefined, { pages: 2 }), "application/pdf")).toMatchObject({ pages: 2, isScan: false });
});

test("a picture of a page is a scan, even with a scanning app's footer", async () => {
  expect(await inspectFile(await scanPdf(), "application/pdf")).toMatchObject({ pages: 1, isScan: true });
  expect((await inspectFile(await scanPdf("Scanned with a phone app"), "application/pdf")).isScan).toBe(true);
});

test("a photo is a scan", async () => {
  expect(await inspectFile(PNG, "image/png")).toEqual({ pages: 1, text: [""], isScan: true });
  expect(await inspectFile(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), "image/jpeg")).toMatchObject({ isScan: true });
});

test("files that can't be read say why", async () => {
  const error = (bytes: Uint8Array, mime: "application/pdf" | "image/png" | "image/jpeg" = "application/pdf") => inspectFile(bytes, mime).catch((e) => e);
  expect(await error(new Uint8Array(5.2 * 1024 * 1024))).toMatchObject({ kind: "too_big", canRetry: false, message: "This file is 5.2 MB. The limit is 4 MB." });
  expect(await error(await textPdf(undefined, { pages: 16 }))).toMatchObject({ kind: "too_many_pages", message: "This PDF has 16 pages. The limit is 15." });
  expect(await error(new Uint8Array(Buffer.from(LOCKED_PDF, "base64")))).toMatchObject({ kind: "locked" });
  expect(await error(new TextEncoder().encode("not a PDF"))).toMatchObject({ kind: "broken" });
  expect(await error(new Uint8Array())).toMatchObject({ kind: "broken" });
  expect(await error(PNG, "image/jpeg")).toMatchObject({ kind: "broken" });
});

test("a tiny file that would take hours is stopped, and other visitors never wait for it", async () => {
  expect((await inspectFile(endlessPdf(2), "application/pdf")).pages, "the same kind of file, but harmless").toBe(1);

  let longestWait = 0;
  let last = performance.now();
  const others = setInterval(() => {
    longestWait = Math.max(longestWait, performance.now() - last);
    last = performance.now();
  }, 20);
  const started = performance.now();
  const error = await inspectFile(endlessPdf(9), "application/pdf").catch((e) => e);
  clearInterval(others);

  expect(error).toMatchObject({ kind: "too_slow", canRetry: false, message: expect.stringContaining("took too long to open") });
  expect(performance.now() - started).toBeLessThan(11_000);
  expect(longestWait).toBeLessThan(1_000);
}, 20_000);
