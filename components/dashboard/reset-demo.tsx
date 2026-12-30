"use client";
/** Puts the demo back to its starting point. It asks first, because nothing can be brought back. */
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/button";
import { Problem } from "@/components/notice";
import { Panel } from "@/components/panel";
import { callApi, messageOf } from "@/lib/client/api";
import { focusOnMount } from "@/lib/client/focus";

export function ResetDemo({ onDone }: { onDone: () => void }) {
  const [isAsking, setIsAsking] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const [isResetting, setIsResetting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  function keep() {
    flushSync(() => setIsAsking(false));
    opener.current?.focus();
  }

  async function reset() {
    setIsResetting(true);
    setProblem(null);
    try {
      await callApi("/api/reset", { method: "POST" });
      setIsAsking(false);
      window.scrollTo({ top: 0 });
      onDone();
    } catch (error) {
      setProblem(messageOf(error));
    }
    setIsResetting(false);
  }

  return (
    <Panel title="Reset demo">
      {isAsking ? (
        <div>
          <p ref={focusOnMount} tabIndex={-1} className="mb-4 max-w-[70ch] font-medium outline-none">Delete your invoices, deliveries, approvals and policy changes? This can&apos;t be undone.</p>
          <div className="flex flex-wrap gap-3">
            <Button tone="danger" busy={isResetting} onClick={reset}>Yes, reset the demo</Button>
            <Button disabled={isResetting} onClick={keep}>Keep everything</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-[70ch] text-sm text-ink-soft">Clears everything you did and brings back the demo company&apos;s first orders and deliveries. Only your own copy changes.</p>
          <Button ref={opener} onClick={() => setIsAsking(true)}>Reset demo</Button>
        </div>
      )}
      {problem && <div className="mt-4"><Problem message={problem} /></div>}
    </Panel>
  );
}
