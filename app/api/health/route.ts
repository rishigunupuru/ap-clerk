export const dynamic = "force-dynamic";

/** Says which settings are present. Never returns their values. */
export function GET() {
  return Response.json({
    ok: true,
    database: Boolean(process.env.DATABASE_URL),
    ai: Boolean(process.env.ANTHROPIC_API_KEY),
  });
}
