"use client";
/** The policy that applies now, and a new one on its way to going live: read, tested, then approved by a different person. */
import { useState } from "react";
import { AlwaysOn } from "@/components/how/always-on";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/empty-state";
import { messageOf, postJson } from "@/lib/client/api";
import { count } from "@/lib/client/format";
import { focusOnMount } from "@/lib/client/focus";
import { useLoad } from "@/lib/client/use-load";
import type { PolicyPage } from "@/lib/views";
import { GoLiveCard } from "./go-live-card";
import { GoLiveSteps } from "./go-live-steps";
import { PolicyEditor } from "./policy-editor";
import { PolicyLoading } from "./policy-loading";
import { PolicyTestResult } from "./policy-test";
import { SentenceTable } from "./sentence-table";
import { SettingsTable } from "./settings-table";
import { VersionList } from "./version-list";

export type PolicyStep = "draft" | "test" | "approve";

export function PolicyScreen() {
  const { data: page, setData: setPage, problem: loadProblem, reload } = useLoad<PolicyPage>("/api/policy");
  const [busy, setBusy] = useState<PolicyStep | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [isWriting, setIsWriting] = useState(false);

  /** Every step answers with the whole page, so there is only one thing to update. */
  async function send(step: PolicyStep, body: object, message?: (page: PolicyPage) => string) {
    setBusy(step);
    setProblem(null);
    setDone(null);
    try {
      const next = await postJson<PolicyPage>(`/api/policy/${step}`, body);
      setPage(next);
      setDone(message?.(next) ?? null);
      setIsWriting(false);
    } catch (error) {
      setProblem(messageOf(error));
    }
    setBusy(null);
  }

  if (!page) return loadProblem ? <Card><ErrorState message={loadProblem.message} onRetry={reload} /></Card> : <PolicyLoading />;
  const { live, draft, loosens, versions, test, sample } = page;
  const shown = draft ?? live;
  const applied = shown.sentences.filter((sentence) => sentence.status === "applied").length;
  const refused = shown.sentences.filter((sentence) => sentence.status === "refused").length;
  const summary = `${applied} of ${count(shown.sentences.length, "sentence")} changed a setting${refused === 0 ? "" : `, and ${refused} ${refused === 1 ? "was" : "were"} refused`}`;
  // Version 1 is the built-in limits. It has no sentences, so the box to paste a policy takes their place.
  const showsEditor = isWriting || shown.sentences.length === 0;

  return (
    <div className="grid gap-4">
      {/* The page moves to the message, because the button that caused it can be far below. */}
      {problem && <div ref={focusOnMount} tabIndex={-1} className="outline-none"><Banner kind="problem" title="That didn't work">{problem}</Banner></div>}
      {done && <div key={done} ref={focusOnMount} tabIndex={-1} className="outline-none"><Banner kind={draft ? "info" : "success"} title={done} /></div>}

      {/* On phones the question comes first. On wide screens it sits at the top of the right column. */}
      <div className={`grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem] ${draft ? "xl:grid-rows-[auto_1fr]" : ""}`}>
        {draft && (
          <GoLiveCard live={live} draft={draft} test={test} loosens={loosens} summary={summary} busy={busy} className="xl:col-start-2"
            onTest={() => send("test", { id: draft.id })}
            onApprove={() => send("approve", { id: draft.id }, (next) => `Version ${next.live.version} now applies to every new check.`)} />
        )}

        <div className={`grid min-w-0 gap-4 xl:col-start-1 xl:row-start-1 ${draft ? "xl:row-span-2" : ""}`}>
          <Card>
            <CardHeader title={draft ? `What version ${draft.version} would change` : "Settings that apply now"} end={draft ? "Nothing has changed yet" : `Version ${live.version}`} />
            <SettingsTable live={live} draft={draft} loosens={loosens} />
          </Card>
          {draft && test && <PolicyTestResult test={test} version={draft.version} />}
          {showsEditor ? (
            <PolicyEditor sample={sample} startText={isWriting ? shown.sourceText : ""} busy={busy}
              onRead={(text) => send("draft", { text }, (next) => `${next.draft?.aiSource === "saved" ? "Claude's saved reading was used." : "Claude read the policy."} Version ${next.draft?.version} is a draft, and nothing has changed yet.`)}
              onCancel={isWriting ? () => setIsWriting(false) : undefined} />
          ) : (
            <Card>
              <CardHeader title={`Version ${shown.version}, sentence by sentence`} note={summary}
                end={<Button size="small" icon="pencil" className="max-sm:mt-1.5" disabled={busy !== null} onClick={() => setIsWriting(true)}>Change the text</Button>} />
              {shown.aiSource === "saved" && (
                <p className="border-t border-rule px-4 py-3 text-ink-soft">Live reading was paused, so this is a saved reading: Claude&apos;s real answer from earlier, for the same sample policy.</p>
              )}
              <SentenceTable sentences={shown.sentences} />
            </Card>
          )}
        </div>

        <div className="grid items-start gap-4 md:max-xl:grid-cols-2 xl:col-start-2">
          <GoLiveSteps draft={draft} />
          <VersionList versions={versions} />
          <Card className="md:max-xl:col-start-2 md:max-xl:row-span-2 md:max-xl:row-start-1">
            <CardHeader title="Always on" note="No policy can switch these off" />
            <AlwaysOn className="border-t border-rule p-4" />
          </Card>
        </div>
      </div>
    </div>
  );
}
