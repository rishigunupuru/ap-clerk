/** How times, dates and small costs are written on screen. All times are Indian time. */

/** 840 -> "0.8 s", 14200 -> "14 s". Very quick steps read "under 0.1 s". */
export function formatSeconds(ms: number): string {
  if (ms < 100) return "under 0.1 s";
  const seconds = ms / 1000;
  return seconds < 10 ? `${seconds.toFixed(1)} s` : `${Math.round(seconds)} s`;
}

/** "2026-12-28" -> "28 Dec 2026". */
export function formatDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** An ISO time -> "30 Dec, 5:41 pm". */
export function formatTime(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
}

/** 12400 millionths of a dollar -> "$0.012". */
export function formatCost(microUsd: number): string {
  return `$${(microUsd / 1_000_000).toFixed(3)}`;
}

/** "Deccan Fasteners Pvt Ltd" -> "Deccan Fasteners". Only comparisons with the invoice and downloads need the full name. */
export function shortName(company: string): string {
  return company.replace(/ Pvt Ltd$/, "");
}

/** For words in the middle of a sentence: "Finance lead" -> "finance lead". "PO number" and "AP reviewer" keep their capitals. */
export function midSentence(words: string): string {
  return /^[A-Z]{2}/.test(words) ? words : words[0].toLowerCase() + words.slice(1);
}

/** "1 check", "3 checks". */
export function count(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;
}
