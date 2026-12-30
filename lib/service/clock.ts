/** Today's date in India, where the company is. The rules get it passed in, so they never look at a clock themselves. */
export function todayInIndia(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}
