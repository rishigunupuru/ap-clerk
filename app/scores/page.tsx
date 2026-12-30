/** How well it works, in two separate parts. The numbers come from data/scores.json; without that file the page says so. */
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Metadata } from "next";
import { DecisionsPart } from "@/components/scores/decisions-part";
import { ReadingPart } from "@/components/scores/reading-part";
import { PageHeader } from "@/components/shell/page-header";
import { formatDate } from "@/lib/client/format";
import type { Scores } from "@/lib/client/scores";

export const metadata: Metadata = { title: "Accuracy" };

/** Read once, when the site is built. Only a missing file means "not measured"; a broken one stops the build. */
async function loadScores(): Promise<Scores | null> {
  const text = await readFile(path.join(process.cwd(), "data", "scores.json"), "utf8").catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  return text === null ? null : JSON.parse(text);
}

export default async function AccuracyPage() {
  const scores = await loadScores();
  return (
    <>
      <PageHeader title="Accuracy">
        Reading and deciding are measured apart, because they fail in different ways. {scores ? `Measured on ${formatDate(scores.measuredOn)}.` : "Nothing has been measured yet."}
      </PageHeader>
      <div className="grid gap-10">
        <ReadingPart scores={scores?.reading ?? null} />
        <DecisionsPart scores={scores?.decisions ?? null} />
      </div>
    </>
  );
}
