"use client";
/** The seven stages of one invoice, all visible from the start. Used while it runs and afterwards. */
import { useEffect, useState } from "react";
import { Icon, type IconName } from "./icons";
import { formatSeconds } from "@/lib/client/format";
import type { Stage, StageKey, StageStatus } from "@/lib/types";

const MARKS: Record<StageStatus, { icon: IconName; word: string; colour: string }> = {
  waiting: { icon: "waiting", word: "Waiting", colour: "text-ink-faint" },
  running: { icon: "working", word: "Working", colour: "text-accent" },
  done: { icon: "check-circle", word: "Done", colour: "text-approved" },
  attention: { icon: "note", word: "Found something", colour: "text-held" },
  skipped: { icon: "dash", word: "Not run", colour: "text-ink-faint" },
  error: { icon: "warning", word: "Failed", colour: "text-problem" },
};

interface StageListProps {
  stages: Stage[];
  /** When each stage started, if this browser saw it start. Lets the running stage count its seconds. */
  startedAt?: Partial<Record<StageKey, number>>;
}

export function StageList({ stages, startedAt = {} }: StageListProps) {
  return (
    <ol>
      {stages.map((stage, i) => {
        const mark = MARKS[stage.status];
        const isQuiet = stage.status === "waiting" || stage.status === "skipped";
        return (
          <li key={stage.key} className="relative grid grid-cols-[20px_1fr_auto] gap-x-3 pb-5 last:pb-0">
            {i < stages.length - 1 && <span aria-hidden="true" className="absolute top-6 bottom-0 left-2.5 -ml-px w-px bg-rule" />}
            <Icon name={mark.icon} size={20} className={`mt-0.5 ${mark.colour}`} />
            <div className="min-w-0">
              <p className={isQuiet ? "text-ink-soft" : "font-medium"}>{stage.name}</p>
              {stage.summary && <p className="text-sm text-ink-soft">{stage.summary}</p>}
            </div>
            <p className="pt-0.5 text-right text-xs tabular-nums text-ink-soft">
              {stage.ms !== null && stage.status !== "running" ? (
                <><span className="sr-only">{mark.word}, </span>{formatSeconds(stage.ms)}</>
              ) : (
                <>{mark.word}{stage.status === "running" && startedAt[stage.key] && <Counting since={startedAt[stage.key]!} />}</>
              )}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

/** Seconds since the stage really started. Hidden from screen readers, which would read out every tick. */
function Counting({ since }: { since: number }) {
  const [now, setNow] = useState(since);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <span aria-hidden="true">, {Math.max(0, Math.floor((now - since) / 1000))} s</span>;
}
