"use client";
/** The "Upload an invoice" button and its window: choose a file or drop one, and it is checked like any other invoice. */
import { useEffect, useId, useState, type DragEvent } from "react";
import { Icon } from "@/components/icons";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/modal";
import { messageOf } from "@/lib/client/api";
import { ACCEPTED_TYPES, prepareUpload } from "@/lib/client/prepare-upload";
import { useLoad } from "@/lib/client/use-load";
import { useStartRun } from "@/lib/client/use-start-run";
import { SAMPLE_TO_UPLOAD } from "@/lib/demo/examples";
import type { SessionView } from "@/lib/views";

export function UploadInvoice({ tone }: { tone?: "primary" }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button tone={tone} icon="upload" onClick={() => setOpen(true)}>Upload an invoice</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Upload an invoice"><UploadForm /></Dialog>
    </>
  );
}

function UploadForm() {
  const id = useId();
  const { start, starting, problem: startProblem } = useStartRun();
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  const [isOver, setIsOver] = useState(false);
  // If this can't be loaded, the upload itself will say what is wrong.
  const { data: session } = useLoad<SessionView>("/api/session");
  const isPaused = session !== null && !session.liveReading;
  const isOff = isPaused || starting !== null;
  const problem = fileProblem ?? startProblem;
  useIgnoreMissedDrops();

  async function send(files: FileList | null) {
    if (!files?.length || isOff) return;
    setFileProblem(null);
    if (files.length > 1) return setFileProblem("Send one invoice at a time.");
    try {
      await start("upload", await prepareUpload(files[0]));
    } catch (error) {
      setFileProblem(messageOf(error));
    }
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setIsOver(false);
    send(event.dataTransfer.files);
  }

  const look = isOff ? "border-rule-strong bg-sunken text-ink-soft" : isOver ? "cursor-copy border-accent bg-accent-wash" : "cursor-pointer border-control bg-sunken hover:border-accent hover:bg-accent-wash";
  return (
    <div className="grid gap-3">
      {!isPaused && (
        <>
          <p className="text-ink-soft">
            Your file is read live. To be approved, an invoice must be addressed to Aurora Labs, our demo company, and match one of its orders. Anything else is stopped, with the reason.
          </p>
          <p className="text-ink-soft">
            No invoice at hand? <a href={SAMPLE_TO_UPLOAD.path} download={SAMPLE_TO_UPLOAD.name} className="font-medium text-accent underline underline-offset-3">Download a sample that matches</a>, then choose it here.
          </p>
        </>
      )}
      <label htmlFor={id} onDragOver={(event) => { event.preventDefault(); setIsOver(true); }} onDragLeave={() => setIsOver(false)} onDrop={drop}
        className={`flex min-h-34 flex-col items-center justify-center rounded-md border border-dashed p-4 text-center has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent ${look}`}>
        <Icon name={starting ? "working" : isPaused ? "pause" : "upload"} size={20} className={`mb-2 ${isPaused ? "text-ink-faint" : "text-accent"}`} />
        <span className="font-medium">{starting ? "Sending your invoice" : isPaused ? "Uploads are paused" : "Choose a file or drop it here"}</span>
        <span className="text-ink-soft">{starting ? "Its page opens in a moment" : "PDF, JPG or PNG, up to 4 MB and 15 pages"}</span>
        <input id={id} type="file" accept={ACCEPTED_TYPES.join(",")} disabled={isOff} className="sr-only"
          onChange={(event) => { send(event.target.files); event.target.value = ""; }} />
      </label>
      {problem && <Banner kind="problem">{problem}</Banner>}
      {isPaused && <Banner kind="attention">{session.message}</Banner>}
      <p className="text-xs text-ink-faint">
        This is a demo, so don&apos;t upload confidential invoices. Files are deleted after 7 days without use.
        {!isPaused && session?.message && ` ${session.message}`}
      </p>
    </div>
  );
}

/** Without this, a file dropped beside the box would open in the browser and replace the app. */
function useIgnoreMissedDrops() {
  useEffect(() => {
    const ignore = (event: Event) => event.preventDefault();
    window.addEventListener("dragover", ignore);
    window.addEventListener("drop", ignore);
    return () => {
      window.removeEventListener("dragover", ignore);
      window.removeEventListener("drop", ignore);
    };
  }, []);
}
