/** How well it works, in two separate parts. The numbers come from data/scores.json; without that file the page says so. */
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Metadata } from "next";
import { DecisionsPart } from "@/components/scores/decisions-part";
import { ReadingPart } from "@/components/scores/reading-part";
import { formatDate } from "@/lib/client/format";
import type { Scores } from "@/lib/client/scores";

export const metadata: Metadata = { title: "Scores" };

/** Read once, when the site is built. Only a missing file means "not measured"; a broken one stops the build. */
async function loadScores(): Promise<Scores | null> {
  const text = await readFile(path.join(process.cwd(), "data", "scores.json"), "utf8").catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  return text === null ? null : JSON.parse(text);
}

export default async function ScoresPage() {
  const scores = await loadScores();
  return (
    <div className="pt-6 sm:pt-8">
      <h1 className="text-xl font-semibold tracking-tight">Scores</h1>
      <p className="mt-1 mb-8 max-w-[72ch] text-ink-soft">
        {scores ? `Measured on ${formatDate(scores.measuredOn)} with ${scores.model}.` : "The scores haven't been measured yet."} Reading and deciding are scored apart, because they fail in different ways.
      </p>
      <div className="space-y-12">
        <ReadingPart scores={scores?.reading ?? null} />
        <DecisionsPart scores={scores?.decisions ?? null} />
      </div>
    </div>
  );
}
