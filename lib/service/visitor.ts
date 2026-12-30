/** Each visitor has a random id in a cookie. It is the only key to their private copy of the demo company. */
export const VISITOR_COOKIE = "workspace";

export function isVisitorId(text: string | undefined): text is string {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(text ?? "");
}
