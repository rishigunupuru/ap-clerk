/** Gives a test file its own empty Postgres schema, so test files never see each other's rows. */
import { Client } from "pg";
import { afterAll, beforeAll, vi } from "vitest";

const DATABASE = process.env.TEST_DATABASE_URL ?? "postgres://clerk:clerk@localhost:5432/clerk_test";

/** Call once at the top of a test file. The app then uses that schema through DATABASE_URL, as it would in real life. */
export function setUpTestDatabase(name: string): void {
  // The process number keeps two people who run the tests at the same time out of each other's tables.
  const schema = `test_${name}_${process.pid}`;
  const url = new URL(DATABASE);
  url.searchParams.set("options", `-c search_path=${schema}`);
  process.env.DATABASE_URL = url.toString();
  vi.setConfig({ testTimeout: 45_000, hookTimeout: 45_000 });

  const run = async (sql: string) => {
    const client = new Client(DATABASE);
    await client.connect();
    await client.query(sql);
    await client.end();
  };
  beforeAll(() => run(`drop schema if exists ${schema} cascade; create schema ${schema}`));
  afterAll(() => run(`drop schema if exists ${schema} cascade`));
}
