/** Makes a CSV file that is safe to open in a spreadsheet, and lets the browser save it. */

export type CsvRow = (string | number)[];

export function toCsv(rows: CsvRow[]): string {
  return rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}

/**
 * A spreadsheet treats text that starts with = + - or @ as a formula and runs it. Supplier names and descriptions
 * come from outside, so an apostrophe goes in front, which makes it plain text. Our own numbers stay numbers.
 */
function cell(value: string | number): string {
  if (typeof value === "number") return String(value);
  const safe = /^\s*[=+\-@]|^[\t\r\n]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function downloadCsv(fileName: string, rows: CsvRow[]): void {
  // The mark at the start tells Excel that the file is UTF-8.
  const url = URL.createObjectURL(new Blob(["\uFEFF" + toCsv(rows)], { type: "text/csv;charset=utf-8" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: fileName });
  link.click();
  URL.revokeObjectURL(url);
}
