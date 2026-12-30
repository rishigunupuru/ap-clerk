/** For tests of the services: their own database, the sample invoices instead of Claude, and always 30 December 2026. */
import { afterAll, beforeAll, vi } from "vitest";
import { SCENARIO_TODAY } from "../../lib/demo/scenarios";
import { setUpTestDatabase } from "../db/test-database";

export function setUpServiceDatabase(name: string): void {
  setUpTestDatabase(`service_${name}`);
}

export function setUpTestReader(): void {
  beforeAll(() => {
    vi.stubEnv("TEST_READER", "1");
    vi.stubEnv("VERCEL", undefined);
    // Only the date is faked. Timers stay real, because the database client needs them.
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${SCENARIO_TODAY}T12:00:00+05:30`) });
  });
  afterAll(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });
}
