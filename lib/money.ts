/** Money helpers. Amounts are whole paise everywhere, so nothing is ever rounded by accident. */

/** 12036000 -> "₹1,20,360". Paise are shown only when there are any. */
export function formatRupees(paise: number): string {
  const sign = paise < 0 ? "-" : "";
  const whole = Math.abs(Math.round(paise));
  const rupees = Math.floor(whole / 100);
  const rest = whole % 100;
  const text = rupees.toLocaleString("en-IN");
  return `${sign}₹${text}${rest ? "." + String(rest).padStart(2, "0") : ""}`;
}

/** An amount as it is on the invoice: "USD 73,160". Without a currency it counts as rupees, and a person is asked about it anyway. */
export function formatMoney(paise: number, currency: string | null): string {
  const inRupees = formatRupees(paise);
  return !currency || currency === "INR" ? inRupees : inRupees.replace("₹", `${currency} `);
}

/**
 * Turns printed money into paise. Understands "Rs. 1,20,360.00", "₹ 1,03,360/-", "120,360.5",
 * "(500.00)" and "250.00 Dr". Returns null when the text isn't clearly one amount.
 */
export function parseAmount(text: string | null | undefined): number | null {
  if (!text) return null;
  let s = text.trim();
  let negative = false;
  if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }
  s = s.replace(/^[-−–]\s*/, () => { negative = !negative; return ""; });
  s = s.replace(/(₹|rs\.?|inr|rupees)/gi, " ").replace(/\/-\s*$/, "").replace(/\b(cr|dr|only)\.?\s*$/i, "").trim();
  s = s.replace(/^[-−–]\s*/, () => { negative = !negative; return ""; });
  s = s.replace(/^\+\s*/, "").replace(/[\s,]/g, "");
  const match = /^(\d+)(?:\.(\d{1,}))?$/.exec(s);
  if (!match) return null;
  const paise = Math.round(Number(`${match[1]}.${match[2] ?? "0"}`) * 100);
  if (!Number.isSafeInteger(paise)) return null;
  return negative && paise !== 0 ? -paise : paise;
}

/** True when two amounts are the same to within one rupee, the usual rounding on an invoice. */
export function within1Rupee(a: number, b: number): boolean {
  return Math.abs(a - b) <= 100;
}
