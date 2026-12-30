/**
 * How much staff time AP Clerk can save. It is an estimate, so every assumption is named here
 * and can be changed on the "Time saved" screen.
 */

/** Median invoices handled by one accounts payable employee in a year, across 4,448 organisations. */
export const INVOICES_PER_PERSON = 11_667;
export const SOURCE = {
  text: "APQC, 4,448 organisations, reported by CFO.com on 9 December 2026",
  url: "https://www.cfo.com/news/how-to-build-ap-capacity-metric-of-the-month/876619/",
};

/** Our assumption: 50 weeks of 40 hours. */
const HOURS_PER_YEAR = 2_000;

/** About 10. It covers the whole payables job, so the saving is always shown as "up to". */
export const MINUTES_BY_HAND = Math.round((HOURS_PER_YEAR * 60) / INVOICES_PER_PERSON);

/** Our assumption, until a real team is timed: reading one question and answering it. */
export const MINUTES_PER_QUESTION = 2;

/** Our assumption, to stay cautious: work that stays with a person on every invoice, such as payments and calls from suppliers. */
export const MINUTES_ALWAYS = 3;

export interface TimeSaved {
  byHand: number;
  withClerk: number;
  saved: number;
  /** 0 to 100. */
  percent: number;
}

/**
 * All in minutes. `answers` counts two where two people must agree.
 * Claude's reading time isn't staff time, so nobody's minutes are counted for it.
 */
export function timeSaved(
  invoices: number, answers: number, minutesByHand = MINUTES_BY_HAND, minutesPerQuestion = MINUTES_PER_QUESTION, minutesAlways = MINUTES_ALWAYS,
): TimeSaved {
  const byHand = invoices * minutesByHand;
  const withClerk = invoices * minutesAlways + answers * minutesPerQuestion;
  const saved = Math.max(0, byHand - withClerk);
  return { byHand, withClerk, saved, percent: byHand === 0 ? 0 : Math.round((saved / byHand) * 100) };
}

/** 76 -> "1 h 16 min", 8000 -> "133 hours". */
export function inHours(minutes: number): string {
  const whole = Math.round(minutes);
  if (whole < 60) return `${whole} min`;
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;
  if (hours >= 10) return `${Math.round(whole / 60).toLocaleString("en-IN")} hours`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}
