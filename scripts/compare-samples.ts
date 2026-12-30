/** Compares saved live readings of our own samples with the true values. Usage: npx tsx scripts/compare-samples.ts <folder> */
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { EXAMPLES } from "../lib/demo/examples";
import { SPECS } from "../lib/demo/specs";
import { specToReading } from "../lib/demo/invoice-pdf";
import type { Field, ReadResult, Reading } from "../lib/types";

const folder = process.argv[2];
let fields = 0;
let wrong = 0;
for (const file of EXAMPLES.flatMap((example) => example.files)) {
  const name = basename(file.path, ".pdf");
  const result = JSON.parse(readFileSync(`${folder}/${name}.json`, "utf8")) as ReadResult;
  const truth = specToReading(SPECS[file.specKey as keyof typeof SPECS]);
  const problems: string[] = [];
  const compare = (label: string, got: unknown, want: unknown) => {
    fields += 1;
    if (JSON.stringify(got ?? null) !== JSON.stringify(want ?? null)) { wrong += 1; problems.push(`${label}: read ${JSON.stringify(got)}, true ${JSON.stringify(want)}`); }
  };
  if (!result.reading) { console.log(name, "NO READING"); continue; }
  for (const key of Object.keys(truth) as (keyof Reading)[]) {
    if (key === "lines") {
      compare("line count", result.reading.lines.length, truth.lines.length);
      truth.lines.forEach((line, i) => { for (const part of ["description", "hsn", "qty", "unitPrice", "amount", "gstRate"] as const) compare(`line ${i + 1} ${part}`, result.reading.lines[i]?.[part], line[part]); });
    } else if (key === "challanNumbers") compare(key, result.reading[key].map((c) => c.value), truth[key].map((c) => c.value));
    else if (key === "docType" || key === "pricesIncludeTax") compare(key, result.reading[key], truth[key]);
    else compare(key, (result.reading[key] as Field<unknown>).value, (truth[key] as Field<unknown>).value);
  }
  console.log(`${problems.length ? "DIFF" : "ok  "} ${name}${problems.length ? "\n       " + problems.join("\n       ") : ""}   disagreements ${result.quality.disagreements.length}, quotes missing ${result.quality.quotesNotFound.length}`);
}
console.log(`${fields - wrong} of ${fields} fields right`);
