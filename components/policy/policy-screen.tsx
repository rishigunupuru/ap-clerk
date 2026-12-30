"use client";
/** The company's own policy: what applies now, a box to paste a new one, and the draft made from it. */
import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/button";
import { TextArea } from "@/components/field";
import { Loading, Notice, Problem } from "@/components/notice";
import { More, Panel } from "@/components/panel";
import { messageOf, postJson } from "@/lib/client/api";
import { useLoad } from "@/lib/client/use-load";
import type { PolicyPage } from "@/lib/views";
import { PolicyDraft } from "./policy-draft";
import { SentenceList } from "./sentence-list";
import { SettingsTable } from "./settings-table";

export function PolicyScreen() {
  const { data: page, setData: setPage, problem: loadProblem, reload } = useLoad<PolicyPage>("/api/policy");
  const [text, setText] = useState("");
  const [isMissing, setIsMissing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const result = useRef<HTMLDivElement>(null);

  /** Every step answers with the whole page, so there is only one thing to update. A message moves the reader up to it. */
  async function send(step: "draft" | "test" | "approve", body: object, message?: (page: PolicyPage) => string) {
    setBusy(step);
    setProblem(null);
    setDone(null);
    try {
      const next = await postJson<PolicyPage>(`/api/policy/${step}`, body);
      setPage(next);
      if (message) {
        setDone(message(next));
        result.current?.focus();
      }
    } catch (error) {
      setProblem(messageOf(error));
    }
    setBusy(null);
  }

  function readPolicy(event: FormEvent) {
    event.preventDefault();
    setIsMissing(text.trim() === "");
    if (text.trim()) send("draft", { text }, (next) => `The policy was read. Version ${next.draft?.version} is a draft, and nothing has changed yet.`);
  }

  if (!page) return loadProblem ? <Problem message={loadProblem.message} onRetry={reload} /> : <Loading what="the policy" />;
  const { live, draft, test, sample } = page;

  return (
    <div className="grid gap-10 lg:grid-cols-[5fr_7fr] lg:gap-x-10 xl:gap-x-14">
      <div className="space-y-10">
        <Panel title="What applies now" aside={`Version ${live.version}`}>
          <SettingsTable live={live} />
          {live.approver && <p className="mt-3 text-sm text-ink-soft">Written by {live.author?.name}, approved by {live.approver.name}, {live.approver.title}.</p>}
          {live.sentences.length > 0 && <More summary="See each sentence of this policy"><SentenceList sentences={live.sentences} /></More>}
        </Panel>
        <form onSubmit={readPolicy} noValidate>
          <Panel title="Use your own policy">
            <TextArea label="Paste your policy in plain English" hint="Up to 40 sentences. Claude sorts them; code checks every number it finds." rows={9} maxLength={6000}
              error={isMissing ? "Paste a policy first, or use the sample." : null} value={text} onChange={(event) => setText(event.target.value)} />
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
              <Button type="submit" tone={draft ? "plain" : "main"} busy={busy === "draft"} disabled={busy !== null}>Read this policy</Button>
              <Button tone="quiet" disabled={busy !== null} onClick={() => setText(sample)}>Use the sample policy</Button>
            </div>
            {busy === "draft" && <p role="status" className="mt-3 text-sm text-ink-soft">Claude is sorting the sentences. This can take a few seconds.</p>}
          </Panel>
        </form>
      </div>
      <div ref={result} tabIndex={-1} className="min-w-0 space-y-10 outline-none">
        {problem && <Problem message={problem} />}
        {done && <Notice>{done}</Notice>}
        {draft
          ? <PolicyDraft live={live} draft={draft} test={test} busy={busy}
              onTest={() => send("test", { id: draft.id })}
              onApprove={() => send("approve", { id: draft.id }, (next) => `Version ${next.live.version} now applies to every new check.`)} />
          : <WhatHappensNext />}
      </div>
    </div>
  );
}

function WhatHappensNext() {
  return (
    <Panel title="What happens to a new policy">
      <ol className="max-w-[70ch] list-decimal space-y-2 pl-5 marker:text-ink-faint">
        <li>Claude sorts each sentence. You see whether it was applied, is always on, can&apos;t be done yet, or is unclear.</li>
        <li>Code checks that every number is really in your text and inside the allowed limits.</li>
        <li>You test the draft on past invoices and see which ones would have ended differently.</li>
        <li>A different person approves it. Only then does it apply.</li>
      </ol>
    </Panel>
  );
}
