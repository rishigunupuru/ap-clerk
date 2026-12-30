/** Compares a code with the secret one in the same time whether or not they are alike, so it can't be guessed bit by bit. */
import { createHash, timingSafeEqual } from "node:crypto";

export function isSecretCode(given: string | null, secret: string | undefined): boolean {
  if (!given || !secret) return false;
  const digest = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(digest(given), digest(secret));
}
