/** Who did what and when, newest first: the system, Claude, a fixed rule or a person. */
import { Icon, type IconName } from "@/components/icons";
import { Words } from "@/components/words";
import { formatTime } from "@/lib/client/format";
import type { RunDetail, TimelineItem } from "@/lib/views";

/** The words after the name make clear when a machine did it. People are shown with their job title instead. */
const KINDS: Record<TimelineItem["whoKind"], { icon: IconName; words: string }> = {
  system: { icon: "file", words: "" },
  ai: { icon: "scan", words: ", AI reading" },
  rule: { icon: "rules", words: ", fixed rule" },
  person: { icon: "person", words: "" },
};

export function Activity({ run }: { run: RunDetail }) {
  return (
    <>
      <ol className="divide-y divide-rule border-t border-rule">
        {run.timeline.toReversed().map(({ id, at, whoKind, who, text }) => (
          <li key={id} className="grid grid-cols-[1rem_minmax(0,1fr)] gap-x-3 px-4 py-2.5 sm:grid-cols-[7.5rem_1rem_minmax(0,1fr)]">
            <time dateTime={at} className="text-ink-faint tabular-nums max-sm:order-1 max-sm:col-start-2 max-sm:text-xs">{formatTime(at)}</time>
            <Icon name={KINDS[whoKind].icon} className="mt-0.5 text-ink-faint" />
            <div>
              <p className="font-medium">{who}{KINDS[whoKind].words}</p>
              {/* Can hold a reason that a person typed. */}
              <p className="wrap-anywhere text-ink-soft"><bdi><Words>{text}</Words></bdi></p>
            </div>
          </li>
        ))}
      </ol>
      <p className="border-t border-rule px-4 py-3 text-xs text-ink-faint">Checked with policy version {run.policyVersion}. This record can only be added to.</p>
    </>
  );
}
