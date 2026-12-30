/** The only place the screens call the server. Every failure becomes an Error with a message fit to show. */

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** Calls the API and returns the raw response, or throws the server's own message. */
export async function callApi(url: string, init?: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new ApiError("Couldn't reach the server. Check your connection and try again.", 0);
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(body?.message ?? `The server couldn't do that (error ${response.status}). Try again.`, response.status);
  }
  return response;
}

export async function getJson<T>(url: string): Promise<T> {
  return (await callApi(url, { cache: "no-store" })).json();
}

export async function postJson<T>(url: string, body: unknown = {}): Promise<T> {
  return (await callApi(url, jsonPost(body))).json();
}

export function jsonPost(body: unknown): RequestInit {
  return { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

/** The message to show for anything that was thrown. */
export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Try again.";
}
