/** The sample invoices in the public folder, which visitors can also download. */
import { readFile } from "node:fs/promises";
import path from "node:path";

/** Written out like this, the build can see that these files must be shipped with the server. */
export async function readSample(samplePath: string): Promise<Uint8Array> {
  return new Uint8Array(await readFile(path.join(process.cwd(), "public", "samples", path.basename(samplePath))));
}
