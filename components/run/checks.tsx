/** Every check on the invoice: what stopped it first, then notes, then a count of what passed. */
import { Icon, type IconName } from "@/components/icons";
import { Money } from "@/components/money";
import { More, Panel } from "@/components/panel";
import { Words } from "@/components/words";
import { count } from "@/lib/client/format";
import type { Check, CheckStatus, Decision } from "@/lib/types";

const MARKS: Record<CheckStatus, { icon: IconName; colour: string; word: string }> = {
  fail: { icon: "cross-circle", colour: "text-held", word: "Stopped it" },
  note: { icon: "note", colour: "text-ink-soft", word: "Note" },
  pass: { icon: "check-circle", colour: "text-approved", word: "Passed" },
  not_run: { icon: "dash", colour: "text-ink-faint", word: "Not run" },
};

export function Checks({ decision }: { decision: Decision }) {
  const withStatus = (status: CheckStatus) => decision.checks.filter((check) => check.status === status);
  const failed = withStatus("fail").sort((a, b) => decision.failed.indexOf(a.rule) - decision.failed.indexOf(b.rule));
  const passed = withStatus("pass");
  const notRun = withStatus("not_run");

  return (
    <Panel title="Checks" aside={failed.length > 0 ? `${count(failed.length, "check")} stopped it` : "Nothing stopped it"}>
      <CheckList checks={[...failed, ...withStatus("note")]} />
      {passed.length > 0 && <More summary={`${count(passed.length, "check")} passed`}><CheckList checks={passed} /></More>}
      {notRun.length > 0 && <More summary={`${count(notRun.length, "check")} not run`}><CheckList checks={notRun} /></More>}
    </Panel>
  );
}

function CheckList({ checks }: { checks: Check[] }) {
  return (
    <ul className="border-rule not-empty:border-t">
      {checks.map((check) => (
        <li key={check.rule} className="border-b border-rule py-3">
          <CheckRow check={check} />
        </li>
      ))}
    </ul>
  );
}

function CheckRow({ check }: { check: Check }) {
  const mark = MARKS[check.status];
  return (
    <div className="grid grid-cols-[18px_1fr] gap-x-2.5 text-sm">
      <Icon name={mark.icon} size={18} className={`mt-px ${mark.colour}`} />
      <div className="min-w-0">
        <p className="font-medium"><span className="sr-only">{mark.word}: </span>{check.name}</p>
        <p className="text-ink-soft">
          <Words>{check.sentence}</Words>
          {check.status === "fail" && check.atRisk !== null && <> <Money paise={check.atRisk} className="font-medium text-ink" /> at risk.</>}
        </p>
        {(check.found || check.expected) && (
          <dl className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
            {check.found && <Side label="Invoice says" value={check.found} />}
            {check.expected && <Side label="We expected" value={check.expected} />}
          </dl>
        )}
      </div>
    </div>
  );
}

function Side({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-soft">{label}</dt>
      <dd className="break-words tabular-nums">{value}</dd>
    </div>
  );
}
