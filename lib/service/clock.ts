/** Dates in India, where the company is. The rules get today's date passed in, so they never look at a clock themselves. */
export function todayInIndia(): string {
  return indiaDate(new Date().toISOString());
}

/** The day in India at that moment, as "2026-12-30". */
export function indiaDate(moment: string): string {
  return new Date(moment).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}
