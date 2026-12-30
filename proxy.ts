/** Runs before every page and API call. It gives a new visitor their random id. */
import { NextResponse, type NextRequest } from "next/server";
import { isVisitorId, VISITOR_COOKIE } from "./lib/service/visitor";

const THIRTY_DAYS = 30 * 24 * 60 * 60;

export function proxy(request: NextRequest) {
  if (isVisitorId(request.cookies.get(VISITOR_COOKIE)?.value)) return NextResponse.next();

  const id = crypto.randomUUID();
  // For the page or API route behind us, which would otherwise not see the cookie until the next request.
  request.cookies.set(VISITOR_COOKIE, id);
  const response = NextResponse.next({ request: { headers: new Headers(request.headers) } });
  response.cookies.set(VISITOR_COOKIE, id, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: THIRTY_DAYS,
  });
  return response;
}

/** Not for files that are the same for everyone. */
export const config = { matcher: "/((?!_next/|samples/|icon.svg|favicon.ico).*)" };
