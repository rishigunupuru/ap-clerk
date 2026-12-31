/**
 * Writes the example invoices to public/samples. Run with: npx tsx scripts/make-samples.ts
 * Running it again gives exactly the same files, which matters because saved readings are found by the file's hash.
 * Scans need Python with Pillow, and pdftoppm (poppler).
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { EXAMPLES, SAMPLE_TO_UPLOAD } from "../lib/demo/examples";
import { renderInvoice } from "../lib/demo/invoice-pdf";
import { SPECS } from "../lib/demo/specs";

const PUBLIC = join(__dirname, "..", "public");

async function makeSamples() {
  mkdirSync(join(PUBLIC, "samples"), { recursive: true });
  const temp = mkdtempSync(join(tmpdir(), "samples-"));
  for (const file of [...EXAMPLES.flatMap((example) => example.files), SAMPLE_TO_UPLOAD]) {
    const spec = SPECS[file.specKey];
    const target = join(PUBLIC, file.path);
    const clean = await renderInvoice(spec);
    if (spec.scan) {
      const cleanFile = join(temp, "clean.pdf");
      writeFileSync(cleanFile, clean);
      execFileSync("python3", ["-I", join(__dirname, "scan.py"), cleanFile, target], { stdio: "inherit" });
    } else {
      writeFileSync(target, clean);
    }
    console.log(`${file.path}  ${Math.ceil(statSync(target).size / 1024)} KB`);
  }
  rmSync(temp, { recursive: true });
}

makeSamples();
