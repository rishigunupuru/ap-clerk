/** The seven stages before anything has happened, so the whole process is visible from the first second. */
import type { Stage, StageKey } from "../types";

const NAMES: [StageKey, string][] = [
  ["receive", "Receive the file"],
  ["read", "Read the invoice"],
  ["check_reading", "Check the reading"],
  ["vendor", "Supplier, tax and duplicates"],
  ["match", "Order and delivery"],
  ["payment", "Bank account and limits"],
  ["decide", "Decide"],
];

export const WAITING_STAGES: Stage[] = NAMES.map(([key, name]) => ({ key, name, status: "waiting", summary: null, ms: null }));
