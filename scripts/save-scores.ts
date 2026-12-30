/** Replaces one half of data/scores.json and keeps the other. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { Scores } from "../lib/client/scores";

const PATH = "data/scores.json";

export function saveScores(part: Partial<Pick<Scores, "reading" | "decisions">>): void {
  const before: Scores = existsSync(PATH) ? JSON.parse(readFileSync(PATH, "utf8")) : { measuredOn: "", reading: null, decisions: null };
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  mkdirSync("data", { recursive: true });
  writeFileSync(PATH, `${JSON.stringify({ ...before, ...part, measuredOn: today }, null, 1)}\n`);
}
