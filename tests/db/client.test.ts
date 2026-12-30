/** The connection: values come back exact, failed work leaves nothing behind, a sleeping database is retried. */
import { connect as connectTo, createServer } from "node:net";
import { describe, expect, it, vi } from "vitest";
import { poolConfig, query, tx } from "../../lib/db/client";
import { setUpTestDatabase } from "./test-database";

setUpTestDatabase("client");

describe("values", () => {
  it("returns large money amounts, quantities and dates exactly", async () => {
    const [row] = await query(
      `select 2147483648::bigint as past_int, 9007199254740991::bigint as largest, 1234.567::numeric as qty,
              sum(x)::numeric as total, '2026-12-28'::date as day, '2026-12-28 10:00+05:30'::timestamptz as moment
       from (values (5000000000::bigint), (5000000001)) as amounts(x)`);
    expect(row).toEqual({
      past_int: 2147483648, largest: Number.MAX_SAFE_INTEGER, qty: 1234.567,
      total: 10000000001, day: "2026-12-28", moment: "2026-12-28T04:30:00.000Z",
    });
  });
});

describe("tx", () => {
  it("keeps everything or nothing", async () => {
    await query("create table notes (text text primary key)");
    await tx(async (q) => { await q("insert into notes values ('kept')"); });
    await expect(tx(async (q) => {
      await q("insert into notes values ('lost')");
      throw new Error("stop");
    })).rejects.toThrow("stop");
    expect(await query("select text from notes")).toEqual([{ text: "kept" }]);
  });

  it("reports a failure even when the work ignored the failing statement", async () => {
    await expect(tx(async (q) => {
      await q("insert into notes values ('also lost')");
      await q("insert into notes values ('kept')").catch(() => {});
    })).rejects.toThrow("Nothing was saved");
    expect(await query("select text from notes")).toEqual([{ text: "kept" }]);
  });
});

describe("connecting", () => {
  it("uses encryption everywhere except on this computer", () => {
    const neon = poolConfig("postgresql://user:secret@ep-demo-pooler.ap-southeast-1.aws.neon.tech/main?sslmode=require");
    expect(neon.ssl).toBe(true);
    expect(neon.connectionString).not.toContain("sslmode");
    expect(poolConfig("postgres://clerk:clerk@localhost:5432/clerk").ssl).toBe(false);
  });

  it("tries again once when the database is waking up", async () => {
    // A stand-in for Neon: it drops the first connection, then passes the rest through to Postgres.
    const real = new URL(process.env.DATABASE_URL!);
    let connections = 0;
    const waking = createServer((socket) => {
      connections += 1;
      if (connections === 1) return socket.destroy();
      const upstream = connectTo(Number(real.port), real.hostname);
      socket.on("error", () => {});
      upstream.on("error", () => {});
      socket.pipe(upstream).pipe(socket);
    });
    await new Promise<void>((done) => waking.listen(0, "127.0.0.1", done));
    const address = waking.address();
    if (address === null || typeof address === "string") throw new Error("No port");

    const through = new URL(real);
    through.port = String(address.port);
    vi.stubEnv("DATABASE_URL", through.toString());
    const shared = globalThis as { apClerkPool?: unknown };
    const usualPool = shared.apClerkPool;
    delete shared.apClerkPool;

    expect(await query("select 1 as one")).toEqual([{ one: 1 }]);
    expect(connections).toBe(2);

    shared.apClerkPool = usualPool;
    vi.unstubAllEnvs();
    waking.close();
  });
});
