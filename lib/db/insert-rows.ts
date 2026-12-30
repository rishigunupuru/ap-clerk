/** One INSERT for many rows, so copying a whole table costs a single round trip to the database. */
import type { Query } from "./client";

/** Table and column names come from our own code, never from a visitor. Values are always sent separately. */
export async function insertRows(q: Query, table: string, columns: string[], rows: unknown[][]): Promise<void> {
  if (rows.length === 0) return;
  const places = rows.map((row, r) => `(${row.map((_, c) => `$${r * columns.length + c + 1}`).join(", ")})`);
  await q(`insert into ${table} (${columns.join(", ")}) values ${places.join(", ")}`, rows.flat());
}
