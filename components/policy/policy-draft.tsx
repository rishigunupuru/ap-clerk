"use client";
/** A draft policy on its way to going live: read it, test it, then a different person approves it. */
import { Button } from "@/components/button";
import { Panel } from "@/components/panel";
import { PersonCard } from "@/components/person-card";
import { count } from "@/lib/client/format";
import { personFor } from "@/lib/people";
import type { PolicyPage, PolicyVersionView } from "@/lib/views";
import { PolicyTestResult } from "./policy-test";
import { SentenceList } from "./sentence-list";
import { SettingsTable } from "./settings-table";

interface PolicyDraftProps {
  live: PolicyVersionView;
  draft: PolicyVersionView;
  test: PolicyPage["test"];
  /** Which button is waiting for the server. */
  busy: string | null;
  onTest: () => void;
  onApprove: () => void;
}

export function PolicyDraft({ live, draft, test, busy, onTest, onApprove }: PolicyDraftProps) {
  const author = draft.author?.name ?? "Someone";
  const applied = draft.sentences.filter((sentence) => sentence.status === "applied").length;
  const approver = personFor("finance_lead");
  return (
    <>
      <Panel title={`Draft, version ${draft.version}`} aside={`${applied} of ${count(draft.sentences.length, "sentence")} applied`}>
        <SentenceList sentences={draft.sentences} />
      </Panel>
      <Panel title="What would change">
        <SettingsTable live={live} draft={draft} />
      </Panel>
      <Panel title="Test on past invoices">
        <p className="mb-3 max-w-[70ch] text-sm text-ink-soft">Runs the rules again on invoices already decided, with the draft&apos;s settings. It uses no AI, and the real outcomes stay as they are.</p>
        <div role="status" className="not-empty:mb-4">{test && <PolicyTestResult test={test} />}</div>
        <Button tone={draft.tested ? "plain" : "main"} busy={busy === "test"} disabled={busy !== null} onClick={onTest}>{draft.tested ? "Test again" : "Test on past invoices"}</Button>
      </Panel>
      <PersonCard person={approver}>
        <p className="max-w-[60ch] text-lg font-medium">Should version {draft.version} replace version {live.version}?</p>
        <p className="mt-1 max-w-[70ch] text-sm text-ink-soft">
          {author} wrote this draft, so a different person has to approve it. Decisions already made keep the version they were made under.
        </p>
        <Button tone={draft.tested ? "main" : "plain"} className="mt-4" busy={busy === "approve"} disabled={busy !== null || !draft.tested} onClick={onApprove}>Approve version {draft.version}</Button>
        {!draft.tested && <p className="mt-2 text-sm">Test it on past invoices first.</p>}
        <p className="mt-4 text-xs text-ink-soft">You are standing in for {approver.name}. The people in this demo are simulated.</p>
      </PersonCard>
    </>
  );
}
