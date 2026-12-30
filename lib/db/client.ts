/**
 * The connection to Postgres. Every other file uses only query() and tx().
 * Works with Neon in production (encrypted, sleeps when idle) and with a local Postgres.
 */
import { Pool, types, type PoolClient, type PoolConfig } from "pg";

// By default pg returns these as text or Date objects. The app wants plain numbers and plain strings.
types.setTypeParser(types.builtins.INT8, Number);
types.setTypeParser(types.builtins.NUMERIC, Number);
types.setTypeParser(types.builtins.DATE, (text) => text);
types.setTypeParser(types.builtins.TIMESTAMPTZ, (text) => new Date(text).toISOString());

/**
 * Runs one statement and returns its rows. Database functions take this as their first argument, so the
 * same function works on its own (pass `query`) or inside a transaction (pass what tx() gives you).
 */
export type Query = <Row>(sql: string, values?: unknown[]) => Promise<Row[]>;

export function poolConfig(databaseUrl: string): PoolConfig {
  const url = new URL(databaseUrl);
  const isLocal = ["localhost", "127.0.0.1"].includes(url.hostname);
  // The `ssl` setting below decides encryption, so the same setting in the address is dropped.
  url.searchParams.delete("sslmode");
  return {
    connectionString: url.toString(),
    ssl: !isLocal,
    max: 5,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 10_000,
    allowExitOnIdle: true,
  };
}

// Kept on globalThis because `next dev` reloads this file on every edit and would leak connections.
const shared = globalThis as { apClerkPool?: Pool };

function pool(): Pool {
  if (shared.apClerkPool) return shared.apClerkPool;
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  const created = new Pool(poolConfig(process.env.DATABASE_URL));
  // A dropped connection already fails the statement using it. Without these it would also stop the server.
  created.on("error", () => {});
  created.on("connect", (client) => client.on("error", () => {}));
  shared.apClerkPool = created;
  return created;
}

/** A sleeping database can refuse the first connection, so try once more. Statements are never repeated. */
async function connect(): Promise<PoolClient> {
  try {
    return await pool().connect();
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 500));
    return pool().connect();
  }
}

function queryOn(client: PoolClient): Query {
  return async <Row>(sql: string, values?: unknown[]) => (await client.query(sql, values)).rows as Row[];
}

export const query: Query = async <Row>(sql: string, values?: unknown[]) => {
  const client = await connect();
  try {
    return await queryOn(client)<Row>(sql, values);
  } finally {
    client.release();
  }
};

/**
 * Runs `work` as one all-or-nothing unit. Inside it, use only the query function it is given.
 * Never call Claude inside: rows stay locked until `work` ends. The 20 s limit frees them if a function freezes.
 */
export async function tx<T>(work: (q: Query) => Promise<T>): Promise<T> {
  const client = await connect();
  try {
    await client.query("begin; set local idle_in_transaction_session_timeout = '20s'");
    const result = await work(queryOn(client));
    const end = await client.query("commit");
    // Postgres answers ROLLBACK, without an error, when a statement failed and `work` ignored it.
    if (end.command !== "COMMIT") throw new Error("Nothing was saved: a statement in this transaction failed");
    client.release();
    return result;
  } catch (error) {
    await client.query("rollback").then(() => client.release(), () => client.release(true));
    throw error;
  }
}
