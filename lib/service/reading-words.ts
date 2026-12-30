/** What happened to the file, in the words used on the timeline and at the first two steps. */
import type { NewEvent } from "../db/events";
import { formatMoney } from "../money";
import type { ReadingQuality, ReadResult } from "../types";

export function pageCount(pages: number): string {
  return pages === 1 ? "1 page" : `${pages} pages`;
}

/** The first line on every timeline. */
export function arrived(fileName: string, pages: number): Omit<NewEvent, "runId"> {
  return { whoKind: "system", who: "AP Clerk", text: `${fileName} arrived, ${pageCount(pages)}.` };
}

/** "Read 1 page twice, because it is a scan" */
export function howItWasRead({ pages, readings }: ReadingQuality): string {
  return readings === 2 ? `Read ${pageCount(pages)} twice, because it is a scan` : `Read ${pageCount(pages)}`;
}

/** "1 line, ₹89,680 in total" */
export function whatWasRead({ reading: { lines, total, currency } }: ReadResult): string {
  const count = lines.length === 1 ? "1 line" : `${lines.length} lines`;
  return `${count}, ${total.value === null ? "no total found" : `${formatMoney(total.value, currency.value)} in total`}`;
}
