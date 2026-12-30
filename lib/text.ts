/** Small helpers for comparing what is printed on invoices. */

/** "INV 1987", "inv-1987" and "INV/1987" all become "INV1987". */
export function cleanNumber(text: string | null | undefined): string {
  return (text ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Only the digits, without leading zeros: "CFS/041" -> "41". */
export function digitsOf(text: string | null | undefined): string {
  return (text ?? "").replace(/\D/g, "").replace(/^0+/, "");
}

/** India's financial year runs April to March: "2026-12-28" -> "2026-27". */
export function financialYear(date: string): string {
  const year = Number(date.slice(0, 4));
  const start = Number(date.slice(5, 7)) >= 4 ? year : year - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

const UNITS: Record<string, string> = {
  no: "piece", nos: "piece", number: "piece", numbers: "piece", pc: "piece", pcs: "piece", piece: "piece", pieces: "piece",
  each: "piece", ea: "piece", unit: "piece", units: "piece", box: "box", boxes: "box", bx: "box", job: "job", jobs: "job",
  packet: "packet", packets: "packet", pkt: "packet", pkts: "packet", kg: "kg", kgs: "kg", set: "set", sets: "set", lot: "lot",
  month: "job", months: "job", service: "job", ls: "lot", hour: "hour", hours: "hour", hrs: "hour",
};

/** "Nos.", "pcs" and "Pieces" are the same unit. Unknown units are kept as they are. */
export function normalizeUnit(text: string | null | undefined): string {
  const word = (text ?? "").toLowerCase().replace(/[^a-z]/g, "");
  return UNITS[word] ?? word;
}

/** Words that matter when comparing two item descriptions. */
export function descriptionWords(text: string | null | undefined): string[] {
  return (text ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter((w) => w.length > 0);
}

const GSTIN_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** A GSTIN has 15 characters. The last one is a check digit worked out from the first 14. */
export function isValidGstin(gstin: string | null | undefined): boolean {
  const text = gstin ?? "";
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/.test(text)) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = GSTIN_CHARS.indexOf(text[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return GSTIN_CHARS[(36 - (sum % 36)) % 36] === text[14];
}
