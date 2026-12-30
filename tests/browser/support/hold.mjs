/**
 * The test reader answers at once, so nothing can be done "while it is running". This holds a lock in the database,
 * which makes every invoice wait at step 3, where its first decision is saved, until the test lets go.
 */
import pg from "pg";

const DATABASE = process.env.DATABASE_URL ?? "postgres://clerk:clerk@localhost:5432/clerk";

/** `t` is the running test. If it fails halfway the lock is let go too, so the next test isn't stuck. Reading still works. */
export async function holdDecisions(t) {
  const client = new pg.Client(DATABASE);
  await client.connect();
  await client.query("begin");
  await client.query("lock table attempts in share mode");
  let isHeld = true;
  async function letGo() {
    if (!isHeld) return;
    isHeld = false;
    await client.query("rollback");
    await client.end();
  }
  t.after(letGo);
  return letGo;
}
