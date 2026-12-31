"use client";
/** The box to paste a policy in plain English. */
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { TextArea } from "@/components/ui/field";
import type { PolicyStep } from "./policy-screen";

interface PolicyEditorProps {
  sample: string;
  /** The text to start from, when an earlier policy is being changed. */
  startText: string;
  busy: PolicyStep | null;
  onRead: (text: string) => void;
  /** Left out when there is nothing to go back to. */
  onCancel?: () => void;
}

export function PolicyEditor({ sample, startText, busy, onRead, onCancel }: PolicyEditorProps) {
  const [text, setText] = useState(startText);
  const [isMissing, setIsMissing] = useState(false);

  function read(event: FormEvent) {
    event.preventDefault();
    setIsMissing(text.trim() === "");
    if (text.trim()) onRead(text);
  }

  return (
    <Card>
      <CardHeader title="Use your own policy" note="Claude sorts the sentences. Code checks every number it finds."
        end={<Button size="small" icon="copy" className="max-sm:mt-1.5" disabled={busy !== null} onClick={() => setText(sample)}>Use the sample policy</Button>} />
      <form onSubmit={read} noValidate className="border-t border-rule p-4">
        <TextArea label="Policy in plain English" hint="Up to 40 sentences. Nothing changes until a different person approves it." rows={11} maxLength={6000}
          error={isMissing ? "Paste a policy first, or use the sample." : null} value={text} onChange={(event) => setText(event.target.value)} />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button type="submit" tone="primary" loading={busy === "draft"} disabled={busy !== null}>Have the AI read it</Button>
          {onCancel && <Button disabled={busy !== null} onClick={onCancel}>Cancel</Button>}
          <p role="status" className="text-xs text-ink-faint">{busy === "draft" && "Claude is sorting the sentences. This can take a few seconds."}</p>
        </div>
      </form>
    </Card>
  );
}
