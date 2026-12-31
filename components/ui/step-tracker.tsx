"use client";
/** The seven steps of one invoice, large, for the top of its page. It follows the invoice live while it runs. */
import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/icons";
import { formatSeconds } from "@/lib/client/format";
import type { Outcome, Stage, StageKey, StageStatus } from "@/lib/types";
import type { StepView } from "@/lib/views";
import { STATUS } from "./status-pill";
import { SHORT_NAMES, stepLabel } from "./steps";
import { TONES, type Tone } from "./tones";

interface StepTrackerProps {
  /** The live stages, with their times. */
  stages: Stage[];
  /** The server's own view of the steps, once the invoice is finished. It is the same as in the lists. */
  steps?: StepView[];
  /** Null while the invoice is running. */
  outcome: Outcome | null;
  /** The step with the main problem, counted from 1. */
  stoppedAt?: number | null;
  /** The person who has to answer, e.g. "Asha". */
  waitingFor?: string | null;
  /** When each stage started, if this browser saw it start. Lets the running step count its seconds. */
  startedAt?: Partial<Record<StageKey, number>>;
}

const LIVE_STATUS: Record<StageStatus, StepView["status"]> = {
  waiting: "waiting", running: "running", done: "passed", attention: "attention", error: "failed", skipped: "not_needed",
};

/** What one step shows. `tone` is null for a step that hasn't run. `isMain` marks the one step to look at. */
interface Look { icon: IconName; tone: Tone | null; note: string; isMain: boolean; since?: number }

const QUESTION_ICON: Partial<Record<Outcome, IconName>> = { needs_review: "question", blocked: "cross-circle" };

export function StepTracker({ stages, steps, outcome, stoppedAt = null, waitingFor = null, startedAt = {} }: StepTrackerProps) {
  const names = steps ?? stages;
  const hasFailed = stages.some((stage) => stage.status === "error");

  function lookOf(stage: Stage, i: number): Look {
    const status = steps?.[i].status ?? LIVE_STATUS[stage.status];
    if (status === "running") return { icon: "working", tone: "accent", note: "Running", isMain: true, since: startedAt[stage.key] };
    if (status === "failed") return { icon: "warning", tone: "problem", note: "Could not finish", isMain: true };
    if (status === "waiting") return { icon: "waiting", tone: null, note: hasFailed ? "Not started" : "Waiting", isMain: false };
    if (status === "not_needed") return { icon: "dash", tone: null, note: "Not needed", isMain: false };
    // The last step says what was decided, not how long that took.
    if (status === "passed" && stage.key === "decide" && outcome) return { icon: "check-circle", tone: STATUS[outcome].tone, note: STATUS[outcome].word, isMain: false };
    if (status === "passed") return { icon: "check-circle", tone: "approved", note: stage.ms === null ? "Done" : capitalised(formatSeconds(stage.ms)), isMain: false };
    // A problem. The main one names the person who has to answer.
    const isMain = stoppedAt === i + 1;
    return {
      icon: (outcome && QUESTION_ICON[outcome]) ?? "alert",
      tone: outcome ? STATUS[outcome].tone : "held",
      note: !isMain ? "Problem found" : outcome === "blocked" ? "Duplicate" : waitingFor ? `Waiting for ${waitingFor}` : "Stopped here",
      isMain,
    };
  }

  const looks = stages.map(lookOf);
  const main = looks.findIndex(({ isMain }) => isMain);
  // On a phone only one step is named: the one to look at, or else the last one that ran.
  const shown = main !== -1 ? main : Math.max(0, looks.findLastIndex(({ tone }) => tone !== null));

  return (
    <section aria-label="The seven steps" className="mb-4 rounded-lg border border-rule bg-sheet">
      <ol className="hidden grid-cols-7 divide-x divide-rule lg:grid">
        {looks.map((look, i) => <Step key={stages[i].key} name={SHORT_NAMES[stages[i].key] ?? names[i].name} look={look} />)}
      </ol>
      <div className="px-4 py-3 lg:hidden">
        <div aria-hidden="true" className="grid grid-cols-7 gap-[3px]">
          {looks.map(({ tone }, i) => <span key={stages[i].key} className={`h-1.5 rounded-[1px] ${tone ? TONES[tone].dot : "bg-rule"}`} />)}
        </div>
        <p className="mt-2 flex justify-between gap-3">
          <span className="font-medium">{stepLabel(names, shown + 1)}</span>
          <span className="shrink-0 text-ink-faint tabular-nums"><Note look={looks[shown]} /></span>
        </p>
      </div>
      <p aria-live="polite" className="sr-only">{outcome ? STATUS[outcome].word : stepLabel(names, shown + 1)}</p>
    </section>
  );
}

function Step({ name, look }: { name: string; look: Look }) {
  const tone = look.tone && TONES[look.tone];
  const highlight = look.isMain ? tone : null;
  return (
    <li aria-current={look.isMain ? "step" : undefined}
      className={`relative flex min-w-0 gap-2 py-3 pr-2 pl-3 first:rounded-l-[7px] last:rounded-r-[7px] max-xl:flex-col max-xl:gap-1 xl:pl-4 ${highlight?.wash ?? ""}`}>
      <Icon name={look.icon} className={`mt-0.5 ${tone?.mark ?? "text-ink-ghost"}`} />
      <div className="min-w-0">
        <p className={look.tone ? "font-medium" : "text-ink-faint"}>{name}</p>
        <p className={`text-xs tabular-nums ${highlight ? `font-medium ${highlight.text}` : "text-ink-faint"}`}><Note look={look} /></p>
      </div>
      {highlight && <span aria-hidden="true" className={`absolute inset-x-0 -bottom-px h-0.5 ${highlight.dot}`} />}
    </li>
  );
}

function Note({ look }: { look: Look }) {
  return look.since ? <Seconds since={look.since} /> : look.note;
}

/** Seconds since the step really started. Hidden from screen readers, which would read out every tick. */
export function Seconds({ since }: { since: number }) {
  const [now, setNow] = useState(since);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(timer);
  }, []);
  return <><span className="sr-only">Running</span><span aria-hidden="true">{(Math.max(0, now - since) / 1000).toFixed(1)} s</span></>;
}

function capitalised(text: string): string {
  return text[0].toUpperCase() + text.slice(1);
}
