/** Is everything the app needs there? Says yes or no, never a value. */
import { query } from "@/lib/db/client";

export const dynamic = "force-dynamic";

export async function GET() {
  const database = await query("select 1").then(() => true, () => false);
  return Response.json({ ok: database, database, ai: Boolean(process.env.ANTHROPIC_API_KEY) });
}
