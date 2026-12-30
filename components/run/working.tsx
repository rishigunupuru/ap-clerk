/** The invoice page while the seven stages run. */
import { StageList } from "@/components/stage-list";
import { Status } from "@/components/status";
import type { Stage, StageKey } from "@/lib/types";
import type { RunDetail } from "@/lib/views";
import { InvoiceFile } from "./invoice-file";
import { Split } from "./split";

interface WorkingProps {
  file: RunDetail["file"] | null;
  stages: Stage[];
  startedAt?: Partial<Record<StageKey, number>>;
}

export function Working({ file, stages, startedAt }: WorkingProps) {
  const done = stages.filter((stage) => stage.status !== "waiting" && stage.status !== "running").length;
  return (
    <Split
      outcome={
        <>
          <Status kind="working" large />
          <h1 className="mt-3 text-xl font-semibold tracking-tight">Checking {file?.name ?? "the invoice"}</h1>
          <p className="mt-1 text-ink-soft">{done} of {stages.length} steps done</p>
        </>
      }
      next={
        <>
          <StageList stages={stages} startedAt={startedAt} />
          <p className="max-w-[60ch] border-t border-rule pt-4 text-sm text-ink-soft">
            Claude only reads the invoice, in step 2, and reads scans a second time in step 3. Every other step is fixed rules.
          </p>
        </>
      }
      invoice={<InvoiceFile file={file} />}
    />
  );
}
