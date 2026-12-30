/**
 * What every API route does the same way: refuse other websites, find the visitor's own workspace, and turn errors into
 * plain messages. Routes only ever get the workspace of the visitor who asks, so nobody can reach someone else's rows.
 */
import type { NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import type { Workspace } from "@/lib/db/workspace";
import { ReadError } from "@/lib/reading";
import { ServiceError } from "@/lib/service/errors";
import { isVisitorId, VISITOR_COOKIE } from "@/lib/service/visitor";
import { workspaceFor } from "@/lib/service/workspace";

type Work<Params> = (request: NextRequest, workspace: Workspace, params: Params) => Promise<Response>;

export function handle<Params = unknown>(work: Work<Params>) {
  return async (request: NextRequest, context: { params: Promise<Params> }): Promise<Response> => {
    try {
      refuseOtherWebsites(request);
      const params = await context.params;
      refuseZeroCharacters(params);
      return await work(request, await workspaceFor(visitorOf(request), request.method !== "GET"), params);
    } catch (error) {
      return problem(error);
    }
  };
}

/** A browser always says which website a POST comes from. Without that header it isn't a browser, so no visitor is being tricked. */
function refuseOtherWebsites(request: NextRequest): void {
  const origin = request.headers.get("origin");
  if (request.method === "GET" || origin === null) return;
  if (!URL.canParse(origin) || new URL(origin).host !== request.headers.get("host")) {
    throw new ServiceError(400, "This request came from another website, so it was refused.");
  }
}

/** Nothing has such a character in its id, and the database can't even look for it. */
function refuseZeroCharacters(params: unknown): void {
  if (Object.values(params ?? {}).some((id) => String(id).includes("\u0000"))) throw new ServiceError(404, "There is nothing here.");
}

/** proxy.ts makes sure the cookie is there, also on a visitor's very first request. */
export function visitorOf(request: NextRequest): string {
  const id = request.cookies.get(VISITOR_COOKIE)?.value;
  if (!isVisitorId(id)) throw new ServiceError(400, "Allow cookies for this site, then reload the page.");
  return id;
}

export async function readBody<T>(request: Request, shape: ZodType<T>): Promise<T> {
  return shape.parse(await request.json());
}

/** Only messages written for the visitor leave the server. Everything else goes to the log. */
export function problem(error: unknown): Response {
  if (error instanceof ServiceError) return refuse(error.status, error.message);
  if (error instanceof ReadError) return refuse(error.canRetry || error.kind === "not_set_up" ? 503 : 400, error.message);
  if (error instanceof ZodError || error instanceof SyntaxError) return refuse(400, "Something in this request is missing or has a wrong value.");
  console.error(error);
  return refuse(500, "Something went wrong on our side. Try again.");
}

function refuse(status: number, message: string): Response {
  return Response.json({ message }, { status });
}
