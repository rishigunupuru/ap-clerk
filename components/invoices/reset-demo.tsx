"use client";
/** Puts the demo back to its starting point. It asks first, because nothing can be brought back. */
import { useState } from "react";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/modal";
import { callApi, messageOf } from "@/lib/client/api";

export function ResetDemo({ onDone, size }: { onDone: () => void; size?: "small" }) {
  const [isAsking, setIsAsking] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function reset() {
    setIsResetting(true);
    setProblem(null);
    try {
      await callApi("/api/reset", { method: "POST" });
      setIsAsking(false);
      onDone();
    } catch (error) {
      setProblem(messageOf(error));
    }
    setIsResetting(false);
  }

  return (
    <>
      <Button size={size} icon="undo" onClick={() => setIsAsking(true)}>Reset demo</Button>
      <Dialog open={isAsking} onClose={() => setIsAsking(false)} title="Reset the demo?" footer={
        <>
          <Button tone="danger" loading={isResetting} onClick={reset}>Reset demo</Button>
          <Button disabled={isResetting} onClick={() => setIsAsking(false)}>Keep my work</Button>
        </>
      }>
        <p>This deletes your uploads, answers, deliveries and policy changes. It can&apos;t be undone.</p>
        <p className="mt-2 text-ink-soft">The example invoices, orders and sample history come back as they were at the start. Only your own copy of the demo changes.</p>
        {problem && <Banner kind="problem" className="mt-4">{problem}</Banner>}
      </Dialog>
    </>
  );
}
