/** A private link. It gives the visitor who opens it a budget of their own, then shows the first screen. */
import { NextResponse, type NextRequest } from "next/server";
import { setWorkspacePool } from "@/lib/db/workspace";
import type { SpendingPool } from "@/lib/db/spend";
import { isSecretCode } from "@/lib/service/secret-code";
import { problem, workspaceOf } from "@/app/api/_lib/handle";

export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }): Promise<Response> {
  const { code } = await params;
  const codes: [SpendingPool, string | undefined][] = [
    ["reviewer", process.env.REVIEWER_CODE], ["owner", process.env.OWNER_CODE], ["testing", process.env.TESTING_CODE],
  ];
  const pool = codes.find(([, secret]) => isSecretCode(code, secret))?.[0];
  if (!pool) return new Response("This link isn't valid.", { status: 404 });
  try {
    const { id } = await workspaceOf(request);
    await setWorkspacePool(id, pool);
    return NextResponse.redirect(new URL("/", request.url));
  } catch (error) {
    return problem(error);
  }
}
