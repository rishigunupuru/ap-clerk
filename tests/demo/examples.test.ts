/** The example files on disk must be the ones the code describes. If this fails, run: npx tsx scripts/make-samples.ts */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { extractText } from "unpdf";
import { describe, expect, it } from "vitest";
import { PURCHASE_ORDERS, VENDORS } from "@/lib/demo/data";
import { EXAMPLES, SAMPLE_TO_UPLOAD } from "@/lib/demo/examples";
import { renderInvoice } from "@/lib/demo/invoice-pdf";
import { SPECS } from "@/lib/demo/specs";

it("shows the examples in the order of the design", () => {
  expect(EXAMPLES.map((example) => example.key)).toEqual(["messy", "delivery", "duplicate", "split", "short", "bank", "clean"]);
});

describe.each([...EXAMPLES, { key: "the sample to upload", poNumbers: ["PO-2013"], files: [SAMPLE_TO_UPLOAD] }])("$key", ({ poNumbers, files }) => {
  it("belongs to a real order from the same supplier", () => {
    for (const number of poNumbers) {
      const order = PURCHASE_ORDERS.find((po) => po.number === number)!;
      const vendor = VENDORS.find((v) => v.code === order.vendorCode)!;
      for (const file of files) {
        expect(SPECS[file.specKey].supplier.name).toBe(vendor.name);
        expect([number, null]).toContain(SPECS[file.specKey].poNumber);
      }
    }
  });

  it.each(files)("$name is up to date", async ({ path, specKey }) => {
    const bytes = new Uint8Array(readFileSync(join(process.cwd(), "public", path)));
    const spec = SPECS[specKey];
    if (!spec.scan) expect(bytes).toEqual(await renderInvoice(spec));

    expect(bytes.length).toBeLessThan(700 * 1024);
    const { totalPages, text } = await extractText(bytes, { mergePages: true });
    expect(totalPages).toBe(1);
    if (spec.scan) expect(text.trim()).toBe("");
    else expect(text).toContain(spec.number);
  });
});

/** Making a scan needs Python with Pillow and poppler, which a build server may not have. */
const canScan = spawnSync("python3", ["-I", "-c", "import PIL"]).status === 0 && spawnSync("pdftoppm", ["-v"]).status === 0;

it.skipIf(!canScan)("scanning the same page twice gives the same file", () => {
  const folder = mkdtempSync(join(tmpdir(), "scan-test-"));
  const scan = (run: string) => {
    const target = join(mkdtempSync(join(folder, run)), "page.pdf");
    execFileSync("python3", ["-I", "scripts/scan.py", "public/samples/DF-2612.pdf", target]);
    return readFileSync(target);
  };
  expect(scan("first").equals(scan("second"))).toBe(true);
});
