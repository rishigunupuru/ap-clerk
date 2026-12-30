/**
 * Remembers the last delivery recorded in this browser, so "What the delivery changed" is still there after a look at an invoice.
 * It is kept outside React and is gone after a reload. The order itself always comes from the server.
 */
import type { DeliveryResult, OrderView } from "@/lib/views";

export interface SavedDelivery extends DeliveryResult {
  savedAt: string;
}

let last: SavedDelivery | null = null;

export function rememberDelivery(result: DeliveryResult): void {
  last = { ...result, savedAt: new Date().toISOString() };
}

/** Null when the order has moved on: a reset, an example that was started again, or a newer delivery. */
export function lastDelivery(order: OrderView): SavedDelivery | null {
  const newest = order.receipts.at(-1);
  const isNewest = last !== null && last.order.number === order.number && newest?.grn === last.grn;
  const isSameQueue = last?.invoices.every(({ runId }) => order.invoices.some(({ id }) => id === runId));
  return isNewest && isSameQueue ? last : null;
}
