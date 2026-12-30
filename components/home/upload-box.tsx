"use client";
/** Lets a visitor send their own invoice: choose a file or drop one. */
import { useEffect, useId, useState, type DragEvent } from "react";
import { Icon } from "@/components/icons";
import { Notice, Problem } from "@/components/notice";
import { getJson, messageOf } from "@/lib/client/api";
import { ACCEPTED_TYPES, prepareUpload } from "@/lib/client/prepare-upload";
import { useStartRun } from "@/lib/client/use-start-run";
import type { SessionView } from "@/lib/views";

export function UploadBox() {
  const id = useId();
  const { start, starting, problem } = useStartRun();
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  const [isOver, setIsOver] = useState(false);
  const session = useSession();
  const isPaused = session !== null && !session.liveReading;
  const isOff = isPaused || starting !== null;

  async function send(file: File | undefined) {
    if (!file || isOff) return;
    setFileProblem(null);
    try {
      await start("upload", await prepareUpload(file));
    } catch (error) {
      setFileProblem(messageOf(error));
    }
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setIsOver(false);
    send(event.dataTransfer.files[0]);
  }

  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-3">
      <h2 id={`${id}-title`} className="text-lg font-semibold">Upload yours</h2>
      <label
        htmlFor={id}
        onDragOver={(event) => { event.preventDefault(); setIsOver(true); }}
        onDragLeave={() => setIsOver(false)}
        onDrop={drop}
        className={`flex min-h-32 flex-col items-center justify-center gap-1 rounded border border-dashed px-4 py-6 text-center has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent ${
          isOff ? "border-rule bg-desk" : "cursor-pointer border-rule-strong bg-sheet hover:border-accent"} ${isOver ? "border-accent bg-accent-wash" : ""}`}
      >
        <Icon name={starting ? "working" : "upload"} size={20} className="mb-1 text-accent" />
        <span className="font-medium">{starting ? "Sending your invoice" : isPaused ? "Uploads are paused" : "Drop an invoice here or choose a file"}</span>
        <span className="text-xs text-ink-soft">PDF, JPG or PNG, up to 4 MB and 15 pages</span>
        <input id={id} type="file" accept={ACCEPTED_TYPES.join(",")} disabled={isOff} className="sr-only"
          onChange={(event) => { send(event.target.files?.[0]); event.target.value = ""; }} />
      </label>
      {(fileProblem ?? problem) && <Problem message={(fileProblem ?? problem)!} />}
      {isPaused && <Notice>{session.message ?? "Live reading is paused, so uploads are off. The examples still work."}</Notice>}
      <p className="text-xs text-ink-soft">
        Demo only. Don&apos;t upload confidential invoices. Files are deleted after 7 days without a new invoice.
        {!isPaused && session?.message && ` ${session.message}`}
      </p>
    </section>
  );
}

/** Asks whether live reading is on. The page doesn't wait for this; if it fails, the upload itself will say why. */
function useSession(): SessionView | null {
  const [session, setSession] = useState<SessionView | null>(null);
  useEffect(() => {
    getJson<SessionView>("/api/session").then(setSession, () => setSession(null));
  }, []);
  return session;
}
