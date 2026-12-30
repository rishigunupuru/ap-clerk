/**
 * The test reader answers at once, so nothing can be done "while it is running". This holds a lock in the database,
 * which makes the server wait in the middle of its work until the test lets go.
 */
import pg from "pg";

const DATABASE = process.env.DATABASE_URL ?? "postgres://clerk:clerk@localhost:5432/clerk";

async function hold(sql, values) {
  const client = new pg.Client(DATABASE);
  await client.connect();
  await client.query("begin");
  await client.query(sql, values);
  return async function letGo() {
    await client.query("rollback");
    await client.end();
  };
}

/** Invoices of this supplier stop at step 3, where their first check needs the supplier. */
export async function holdSupplier(visitor, vendorCode) {
  const cookie = (await visitor.context.cookies()).find(({ name }) => name === "workspace");
  return hold("select 1 from vendors where workspace_id = $1 and code = $2 for no key update", [cookie.value, vendorCode]);
}

/** Everybody's invoices stop at step 3, because the policy can't be read. The order page doesn't need it. */
export const holdPolicy = () => hold("lock table policy_versions in access exclusive mode");
