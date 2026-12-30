/** The invoice page while the seven steps run. Each step says what it does, and what it found once it is done. */
import { Icon, type IconName } from "@/components/icons";
import { Card, CardHeader, DecisionCard } from "@/components/ui/card";
import { StatusPill } from "@/components/ui/status-pill";
import { StepTracker } from "@/components/ui/step-tracker";
import { SHORT_NAMES } from "@/components/ui/steps";
import { count } from "@/lib/client/format";
import type { Stage, StageKey, StageStatus } from "@/lib/types";
import type { RunDetail } from "@/lib/views";
import { InvoiceFile } from "./invoice-file";
import { RunLayout } from "./run-layout";

interface RunningProps {
  /** Null until the server has answered once. */
  file: RunDetail["file"] | null;
  fileName: string | null;
  stages: Stage[];
  startedAt?: Partial<Record<StageKey, number>>;
}

export function Running({ file, fileName, stages, startedAt }: RunningProps) {
  const running = stages.findIndex((stage) => stage.status === "running");
  // Between two steps nothing is running for a moment. The next one is about to start.
  const at = running === -1 ? Math.max(0, stages.findIndex((stage) => stage.status === "waiting")) : running;
  const { title, text } = nowDoing(stages[at], file);
  return (
    <RunLayout
      title={fileName ?? "New invoice"}
      status={<StatusPill kind="running" />}
      facts={file ? [{ label: "Pages", value: file.pages }] : undefined}
      tracker={<StepTracker stages={stages} outcome={null} startedAt={startedAt} />}
      decision={
        <DecisionCard tone="accent" icon="working" strip={`Step ${at + 1} of 7`} stripEnd={<span className="max-sm:hidden">No one is needed yet</span>} title={title}>
          <p className="mt-1 text-base text-ink-soft">{text}</p>
          <p className="mt-3 text-xs text-ink-faint">You can leave this page. The check carries on, and the invoice will be in your list.</p>
        </DecisionCard>
      }
      invoice={<InvoiceFile file={file} />}
      details={<StepList stages={stages} />}
    />
  );
}

function nowDoing({ key, summary }: Stage, file: RunDetail["file"] | null): { title: string; text: string } {
  if (key === "receive") return { title: "Opening the file", text: "Checking its type, size and number of pages before anything is read." };
  if (key !== "read") return { title: "Fixed rules are checking the invoice", text: "No AI decides anything. The same facts always give the same answer." };
  return {
    title: `Claude is reading ${file ? count(file.pages, "page") : "the invoice"}`,
    text: summary?.includes("scan")
      ? "This is a scan, so it is read twice. The two readings must agree before anything is checked."
      : "Every value comes with the exact words it was copied from. Code then looks for those words in the PDF.",
  };
}

const WHAT_IT_DOES: Record<StageKey, string> = {
  receive: "Is it a PDF or a picture we can open?",
  read: "Claude copies each field and the words around it.",
  check_reading: "Do the sums add up? Are the copied words really there?",
  vendor: "Do we know the supplier? Is the tax right? Have we had this bill before?",
  match: "Does it match the order, the price and what arrived?",
  payment: "Is the bank account the one on file?",
  decide: "One outcome, and one question to one person if something is wrong.",
};

const LOOKS: Record<StageStatus, { icon: IconName; colour: string }> = {
  waiting: { icon: "waiting", colour: "text-ink-ghost" },
  running: { icon: "working", colour: "text-accent" },
  done: { icon: "check-circle", colour: "text-approved-dot" },
  attention: { icon: "alert", colour: "text-held-dot" },
  error: { icon: "warning", colour: "text-problem" },
  skipped: { icon: "dash", colour: "text-ink-ghost" },
};

/** Also used when the system couldn't finish, to show how far it got. */
export function StepList({ stages }: { stages: Stage[] }) {
  return (
    <Card>
      <CardHeader title="What happens in each step" end="Only step 2 uses AI. Scans are read a second time." />
      <ol className="divide-y divide-rule border-t border-rule">
        {stages.map((stage) => {
          const { icon, colour } = LOOKS[stage.status];
          const isOpen = stage.status === "waiting" || stage.status === "skipped";
          return (
            <li key={stage.key} className={`grid grid-cols-[1rem_minmax(0,1fr)] gap-x-2.5 px-4 py-2.5 md:grid-cols-[1rem_9rem_minmax(0,1fr)] ${stage.status === "running" ? "bg-accent-wash" : ""}`}>
              <Icon name={icon} className={`mt-0.5 ${colour}`} />
              <span className={isOpen ? "text-ink-faint" : "font-medium"}>{SHORT_NAMES[stage.key] ?? stage.name}</span>
              <span className={`max-md:col-start-2 ${isOpen ? "text-ink-faint" : "text-ink-soft"}`}>{(!isOpen && stage.summary) || WHAT_IT_DOES[stage.key]}</span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
