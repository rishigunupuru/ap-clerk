/** Text copied out of a PDF can hold characters Postgres refuses to store: a zero byte, or half of an emoji. */

/** Returns the same value with those characters removed or replaced. */
export function storable<T>(value: T): T {
  const clean = (_key: string, item: unknown) =>
    typeof item === "string" ? item.replaceAll("\u0000", "").toWellFormed() : item;
  return JSON.parse(JSON.stringify(value, clean)) as T;
}
