/** Which budget this visitor uses, and whether live reading is on. Unlike the other routes it works without a workspace. */
import type { NextRequest } from "next/server";
import { sessionView } from "@/lib/service/views/session";
import { problem, visitorOf } from "../_lib/handle";

export async function GET(request: NextRequest): Promise<Response> {
  try {
    return Response.json(await sessionView(visitorOf(request)));
  } catch (error) {
    return problem(error);
  }
}
