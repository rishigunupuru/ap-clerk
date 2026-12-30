/** What the draft would have done to invoices already decided. Their real outcomes don't change. */
import { BeforeAfter } from "@/components/before-after";
import { count } from "@/lib/client/format";
import type { PolicyTest } from "@/lib/views";

export function PolicyTestResult({ test }: { test: PolicyTest }) {
  if (test.tested === 0) return <p className="text-sm">There are no past invoices to test on yet. Run an example first, then test again.</p>;
  return (
    <div className="space-y-3">
      <p className="text-sm">
        Tested on {count(test.tested, "past invoice")}. {test.changes.length === 0 ? "None would have a different outcome." : `${test.changes.length} would have a different outcome:`}
      </p>
      {test.changes.length > 0 && <BeforeAfter rows={test.changes} />}
      {test.untested.length > 0 && (
        <p className="text-sm text-ink-soft">No past invoice reached these rules, so the test says nothing about them: {test.untested.join(", ")}.</p>
      )}
    </div>
  );
}
