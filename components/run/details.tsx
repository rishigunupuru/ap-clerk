"use client";
/** The evidence behind the decision, in three tabs: every check, every value read, and who did what. */
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { TabPanel, Tabs } from "@/components/ui/tabs";
import { count } from "@/lib/client/format";
import type { ReadingQuality } from "@/lib/types";
import type { CheckView, RunDetail } from "@/lib/views";
import { Activity } from "./activity";
import { Checks } from "./checks";
import { Fields } from "./fields";
import { fieldRows } from "./field-rows";
import type { Mark } from "./invoice-file";

type Tab = "checks" | "fields" | "activity";

interface DetailsProps {
  run: RunDetail;
  /** The checks as they were before the last answer on this page. */
  checksBefore: CheckView[] | null;
  mark: Mark | null;
  onMark: (mark: Mark) => void;
}

export function Details({ run, checksBefore, mark, onMark }: DetailsProps) {
  const [tab, setTab] = useState<Tab>("checks");
  const fields = fieldRows(run);
  return (
    <Card>
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-3 px-3 py-2">
        <Tabs label="Evidence" panelId="evidence" value={tab} onChange={setTab} tabs={[
          { key: "checks", label: "Checks", count: run.checks.length },
          { key: "fields", label: "Invoice fields", count: fields.length },
          { key: "activity", label: "Activity", count: run.timeline.length },
        ]} />
        {run.quality && <p className="pr-1 text-xs text-ink-faint max-sm:hidden">{howItWasRead(run.quality)}</p>}
      </div>
      <TabPanel id="evidence" tab={tab}>
        {tab === "checks" && <Checks run={run} before={checksBefore} />}
        {tab === "fields" && <Fields run={run} rows={fields} mark={mark} onMark={onMark} />}
        {tab === "activity" && <Activity run={run} />}
      </TabPanel>
    </Card>
  );
}

/** Scans are compared with a second reading, digital PDFs with their own text. */
function howItWasRead({ isScan, readings, disagreements, quotesNotFound }: ReadingQuality): string {
  if (isScan && readings === 1) return "Read once.";
  if (isScan) return disagreements.length === 0 ? "Read twice. Both readings agree on the key fields." : `Read twice. The readings differ on ${count(disagreements.length, "field")}.`;
  return quotesNotFound.length === 0 ? "Read once. The words are in the PDF." : `Read once. ${count(quotesNotFound.length, "value")} not found in the PDF.`;
}
