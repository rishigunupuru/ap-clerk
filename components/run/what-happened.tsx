/** The timeline: who did what and when. The seven stages with their times are one click further. */
import { More, Panel } from "@/components/panel";
import { StageList } from "@/components/stage-list";
import { Words } from "@/components/words";
import { formatSeconds, formatTime } from "@/lib/client/format";
import type { RunDetail, TimelineItem } from "@/lib/views";

/** Added after the name, so it is clear when a machine did it. People are shown with their job title instead. */
const KINDS: Record<TimelineItem["whoKind"], string> = { ai: ", AI reading", rule: ", fixed rule", person: "", system: "" };

export function WhatHappened({ run }: { run: RunDetail }) {
  const totalMs = run.stages.reduce((sum, stage) => sum + (stage.ms ?? 0), 0);
  return (
    <Panel title="What happened" aside={`Policy version ${run.policyVersion}`}>
      <ol className="border-t border-rule text-sm">
        {run.timeline.map((item) => (
          <li key={item.id} className="grid gap-x-4 border-b border-rule py-2.5 sm:grid-cols-[8rem_1fr]">
            <time dateTime={item.at} className="text-xs leading-5 tabular-nums text-ink-soft">{formatTime(item.at)}</time>
            <div>
              <p><Words>{item.text}</Words></p>
              <p className="text-xs text-ink-soft">{item.who}{KINDS[item.whoKind]}</p>
            </div>
          </li>
        ))}
      </ol>
      <More summary={`${run.stages.length} steps in ${formatSeconds(totalMs)}`}>
        <div className="pt-3"><StageList stages={run.stages} /></div>
      </More>
    </Panel>
  );
}
