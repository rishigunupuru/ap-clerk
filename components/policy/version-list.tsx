/** The versions of the policy, newest first, with who wrote and who approved each one. */
import { Card, CardHeader } from "@/components/ui/card";
import { formatTime } from "@/lib/client/format";
import type { PolicyVersionView } from "@/lib/views";

const STATUS: Record<PolicyVersionView["status"], { word: string; dot: string }> = {
  live: { word: "Applies now", dot: "bg-approved-dot" },
  draft: { word: "Draft", dot: "bg-review-dot" },
  old: { word: "Replaced", dot: "bg-rejected-dot" },
};

export function VersionList({ versions }: { versions: PolicyVersionView[] }) {
  return (
    <Card>
      <CardHeader title="Versions" />
      <ul className="divide-y divide-rule border-t border-rule">
        {versions.map(({ id, version, status, author, approver, createdAt }) => (
          <li key={id} className="px-4 py-3">
            <p className="flex justify-between gap-3">
              <span className="font-medium">Version {version}</span>
              <span className="flex items-center gap-1.5 text-xs font-medium text-ink-soft"><span aria-hidden="true" className={`size-1.5 rounded-full ${STATUS[status].dot}`} />{STATUS[status].word}</span>
            </p>
            <p className="text-xs text-ink-faint">
              {author ? `Written by ${author.name}, ${formatTime(createdAt)}.` : "The built-in limits. Nobody has changed them."}
              {approver && ` Approved by ${approver.name}.`}
            </p>
          </li>
        ))}
      </ul>
    </Card>
  );
}
