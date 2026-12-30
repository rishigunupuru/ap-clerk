/** The question for the person who approves a new policy, with what they need to know first. */
import { Icon } from "@/components/icons";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { DecisionCard } from "@/components/ui/card";
import { count, midSentence } from "@/lib/client/format";
import { SETTINGS } from "@/lib/client/policy-words";
import { personFor } from "@/lib/people";
import type { PolicyPage, PolicyVersionView } from "@/lib/views";
import type { PolicyStep } from "./policy-screen";

interface GoLiveCardProps {
  live: PolicyVersionView;
  draft: PolicyVersionView;
  test: PolicyPage["test"];
  /** Limits that apply today and that this draft would loosen. */
  loosens: PolicyPage["loosens"];
  /** "5 of 10 sentences changed a setting, and 1 was refused" */
  summary: string;
  busy: PolicyStep | null;
  className?: string;
  onTest: () => void;
  onApprove: () => void;
}

export function GoLiveCard({ live, draft, test, loosens, summary, busy, className, onTest, onApprove }: GoLiveCardProps) {
  const approver = personFor("finance_lead");
  if (SETTINGS.every(({ key }) => draft.settings[key] === live.settings[key])) {
    return (
      <DecisionCard tone="accent" icon="check" className={className} strip="Nothing to approve" title="This text changes no limit">
        <p className="mt-3 text-ink-soft">{summary}. Version {live.version} stays as it is. To change a limit, write it with a number, such as &ldquo;Price rises up to 1% may be accepted by the buyer.&rdquo;</p>
      </DecisionCard>
    );
  }
  const testedOn = test ? `Tested on ${count(test.tested, "past invoice")}: ${test.changes.length} would end differently.` : "Tested on past invoices.";
  // The next step comes first and is the only coloured button.
  const runTest = (
    <Button key="test" tone={draft.tested ? "secondary" : "primary"} size="large" loading={busy === "test"} disabled={busy !== null} onClick={onTest}>
      {draft.tested ? "Test again" : "Test on past invoices"}
    </Button>
  );
  const approve = (
    <Button key="approve" tone={draft.tested ? "primary" : "secondary"} size="large" loading={busy === "approve"} disabled={busy !== null || !draft.tested} onClick={onApprove}>
      Approve version {draft.version}
    </Button>
  );
  return (
    <DecisionCard tone="review" icon="question" className={className} strip={`One question for ${approver.name}, ${approver.title.toLowerCase()}`}
      title={`Should version ${draft.version} replace version ${live.version}?`}>
      <ul className="mt-3 grid gap-2 text-ink-soft">
        <Fact isDone>{summary}.</Fact>
        <Fact isDone={draft.tested}>{draft.tested ? testedOn : "Not tested on past invoices yet."}</Fact>
      </ul>
      {loosens.length > 0 && (
        <Banner kind="attention" title={`This loosens ${count(loosens.length, "limit that applies", "limits that apply")} today`} className="mt-3">
          <ul className="mt-1 grid gap-1">
            {SETTINGS.filter(({ key }) => loosens.includes(key)).map(({ key, name, value }) => (
              <li key={key}>{name}: {midSentence(value(live.settings))} now, {midSentence(value(draft.settings))} in version {draft.version}</li>
            ))}
          </ul>
        </Banner>
      )}
      <div className="mt-4 grid gap-2 sm:max-xl:grid-cols-2">{draft.tested ? [approve, runTest] : [runTest, approve]}</div>
      <p className="mt-3 text-xs text-ink-faint">
        {!draft.tested && "A draft has to be tested before it can be approved. "}
        {draft.author?.name ?? "Someone else"} wrote it, so {approver.name} approves it. You stand in for both. Decisions already made keep the version they were made under.
      </p>
    </DecisionCard>
  );
}

function Fact({ isDone, children }: { isDone: boolean; children: React.ReactNode }) {
  return (
    <li className="flex gap-2.5">
      <Icon name={isDone ? "check" : "waiting"} className={`mt-0.5 ${isDone ? "text-approved-dot" : "text-ink-ghost"}`} />
      <span>{children}</span>
    </li>
  );
}
